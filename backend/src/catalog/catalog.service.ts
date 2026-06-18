import { Injectable, NotFoundException } from '@nestjs/common';
import type { CatalogView, DataSource, SourceOverride } from '@platform/shared';
import { IntrospectionService } from '../introspection/introspection.service';
import { ArchitectureRepositoryService } from '../repository/architecture-repository.service';

/**
 * Holds the effective metadata catalog: introspected sources merged with the
 * developer override layer. The override layer now lives in the **Architecture
 * Repository** (versioned + audited), so customizations survive re-introspection
 * *and* restarts, and every change is traceable and revertible.
 */
@Injectable()
export class CatalogService {
  private cache: DataSource[] | null = null;

  constructor(
    private readonly introspection: IntrospectionService,
    private readonly repo: ArchitectureRepositoryService,
  ) {
    this.seedOverrides();
  }

  /** Resolve the override for a source under the chosen view (consumer=base only). */
  private overrideFor(id: string, view: CatalogView): SourceOverride | undefined {
    return view === 'developer' ? this.repo.effectiveOverride(id) : this.repo.getOverride(id);
  }

  /** Build the catalog for either projection: consumer (immutable base) or developer (base+workspace). */
  effectiveCatalog(view: CatalogView, includeUnexposed = false): DataSource[] {
    return this.introspection
      .introspect()
      .map((s) => this.applyOverride(s, this.overrideFor(s.id, view)))
      .filter((s) => !this.overrideFor(s.id, view)?.deleted) // honor hard-delete tombstone
      .filter((s) => includeUnexposed || this.isExposed(s.id, view));
  }

  /** Re-read the schema and rebuild the cached consumer catalog. */
  refresh(): DataSource[] {
    this.cache = this.effectiveCatalog('consumer');
    return this.cache;
  }

  /** Consumer (immutable baseline) catalog — cached. */
  list(): DataSource[] {
    if (!this.cache) this.refresh();
    return this.cache!;
  }

  /** Developer catalog: baseline with the workspace overlay applied. */
  listDeveloper(): DataSource[] {
    return this.effectiveCatalog('developer');
  }

  listAll(includeUnexposed = false): DataSource[] {
    return this.effectiveCatalog('consumer', includeUnexposed);
  }

  get(id: string, view: CatalogView = 'consumer'): DataSource {
    const found = this.effectiveCatalog(view).find((s) => s.id === id);
    if (!found) throw new NotFoundException(`Data source '${id}' is not in the ${view} catalog (deleted, unexposed, or unknown).`);
    return found;
  }

  setOverride(id: string, override: SourceOverride, actor = 'system'): DataSource {
    this.repo.saveOverride(id, override, actor);
    this.refresh();
    const found = this.effectiveCatalog('consumer', true).find((s) => s.id === id);
    if (!found) throw new NotFoundException(`Data source '${id}' does not exist.`);
    return found;
  }

  isExposed(id: string, view: CatalogView = 'consumer'): boolean {
    return this.overrideFor(id, view)?.exposed !== false;
  }

  private applyOverride(source: DataSource, ov: SourceOverride | undefined): DataSource {
    if (!ov) return source;

    let fields = source.fields;
    if (ov.hiddenFields?.length) {
      fields = fields.filter((f) => !ov.hiddenFields!.includes(f.name));
    }
    if (ov.fields) {
      fields = fields.map((f) => (ov.fields![f.name] ? { ...f, ...ov.fields![f.name] } : f));
    }

    return {
      ...source,
      label: ov.label ?? source.label,
      description: ov.description ?? source.description,
      capabilities: { ...source.capabilities, ...ov.capabilities },
      fields,
    };
  }

  /** Seed example overrides (only if the repository has none yet). */
  private seedOverrides(): void {
    if (!this.repo.getOverride('public.orders')) {
      this.repo.saveOverride('public.orders', { label: 'Sales Orders', capabilities: { create: false, delete: false } }, 'system');
    }
    if (!this.repo.getOverride('public.customers')) {
      this.repo.saveOverride('public.customers', { fields: { full_name: { label: 'Customer Name' } } }, 'system');
    }
  }
}
