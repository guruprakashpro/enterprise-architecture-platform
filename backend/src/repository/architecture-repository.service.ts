import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { PageDefinition, SourceOverride } from '@platform/shared';
import { REPOSITORY_STORE, type AuditEvent, type RepositoryStore, type VersionedRecord } from './repository.types';

/**
 * The Architecture Repository (TOGAF sense): a governed, versioned, audited home
 * for architecture content — here the source override layer and page definitions.
 * Every mutation is recorded as a new immutable version and an audit event, which
 * is what makes the platform's metadata changes traceable and reversible.
 */
@Injectable()
export class ArchitectureRepositoryService {
  constructor(@Inject(REPOSITORY_STORE) private readonly store: RepositoryStore) {}

  /** Workspace-tier keys are namespaced so they never mix with the base tier. */
  private static readonly WS = '__ws__:';
  private wsKey(sourceId: string): string {
    return `${ArchitectureRepositoryService.WS}${sourceId}`;
  }

  // --- base tier (immutable consumer baseline) -------------------------------

  saveOverride(sourceId: string, override: SourceOverride, actor = 'system'): VersionedRecord<SourceOverride> {
    const merged = { ...(this.store.getOverride(sourceId) ?? {}), ...override };
    const record = this.store.putOverride(sourceId, merged, actor);
    this.store.appendAudit({ actor, action: 'override.update', target: sourceId, details: { version: record.version, change: override } });
    return record;
  }

  getOverride(sourceId: string): SourceOverride | undefined {
    return this.store.getOverride(sourceId);
  }

  /** Base-tier overrides only (excludes workspace keys) — the consumer baseline. */
  getAllOverrides(): Record<string, SourceOverride> {
    const all = this.store.getAllOverrides();
    const out: Record<string, SourceOverride> = {};
    for (const [k, v] of Object.entries(all)) {
      if (!k.startsWith(ArchitectureRepositoryService.WS)) out[k] = v;
    }
    return out;
  }

  // --- workspace tier (developer overlay) ------------------------------------

  /** Developer add/override in the workspace, layered over the immutable base. */
  saveWorkspaceOverride(sourceId: string, override: SourceOverride, actor = 'system'): VersionedRecord<SourceOverride> {
    const merged = { ...(this.store.getOverride(this.wsKey(sourceId)) ?? {}), ...override };
    const record = this.store.putOverride(this.wsKey(sourceId), merged, actor);
    this.store.appendAudit({ actor, action: 'workspace.override', target: sourceId, details: { version: record.version, change: override } });
    return record;
  }

  /** Developer HARD delete in the workspace — a tombstone removing the source from the merged result. */
  deleteInWorkspace(sourceId: string, actor = 'system'): VersionedRecord<SourceOverride> {
    const record = this.store.putOverride(this.wsKey(sourceId), { deleted: true }, actor);
    this.store.appendAudit({ actor, action: 'workspace.delete', target: sourceId, details: { version: record.version } });
    return record;
  }

  getWorkspaceOverride(sourceId: string): SourceOverride | undefined {
    return this.store.getOverride(this.wsKey(sourceId));
  }

  getAllWorkspaceOverrides(): Record<string, SourceOverride> {
    const all = this.store.getAllOverrides();
    const out: Record<string, SourceOverride> = {};
    for (const [k, v] of Object.entries(all)) {
      if (k.startsWith(ArchitectureRepositoryService.WS)) out[k.slice(ArchitectureRepositoryService.WS.length)] = v;
    }
    return out;
  }

  /** Base override merged with the workspace overlay — the developer's effective view. */
  effectiveOverride(sourceId: string): SourceOverride | undefined {
    const base = this.store.getOverride(sourceId);
    const ws = this.store.getOverride(this.wsKey(sourceId));
    if (!base && !ws) return undefined;
    return { ...base, ...ws };
  }

  /** Discard all developer workspace changes (append-only: writes empty overlays). */
  resetWorkspace(actor = 'system'): void {
    for (const sourceId of Object.keys(this.getAllWorkspaceOverrides())) {
      this.store.putOverride(this.wsKey(sourceId), {}, actor);
    }
    this.store.appendAudit({ actor, action: 'workspace.reset', target: '*' });
  }

  /**
   * Promote the developer workspace into a new immutable base baseline (deploy).
   * Each workspace overlay is merged onto its base and written as a new base
   * version; then the workspace is cleared. This is what the deployed artifact
   * leverages: a sealed baseline produced from the developer's workable layer.
   */
  publishWorkspace(actor = 'system'): { published: string[] } {
    const ws = this.getAllWorkspaceOverrides();
    const published: string[] = [];
    for (const [sourceId, overlay] of Object.entries(ws)) {
      // Skip no-op overlays left behind by a previous reset.
      if (Object.keys(overlay).length === 0) continue;
      const merged = { ...(this.store.getOverride(sourceId) ?? {}), ...overlay };
      this.store.putOverride(sourceId, merged, actor);
      published.push(sourceId);
    }
    this.resetWorkspace(actor);
    this.store.appendAudit({ actor, action: 'workspace.publish', target: '*', details: { published } });
    return { published };
  }

  overrideHistory(sourceId: string): VersionedRecord<SourceOverride>[] {
    return this.store.listOverrideVersions(sourceId);
  }

  /** Revert a source's override to an earlier version (records a new version). */
  revertOverride(sourceId: string, version: number, actor = 'system'): VersionedRecord<SourceOverride> {
    const target = this.store.listOverrideVersions(sourceId).find((v) => v.version === version);
    if (!target) throw new BadRequestException(`No version ${version} for override '${sourceId}'.`);
    const record = this.store.putOverride(sourceId, target.value, actor);
    this.store.appendAudit({ actor, action: 'override.revert', target: sourceId, details: { revertedTo: version, newVersion: record.version } });
    return record;
  }

  // --- pages -----------------------------------------------------------------

  savePage(page: PageDefinition, actor = 'system'): VersionedRecord<PageDefinition> {
    const record = this.store.putPage(page, actor);
    this.store.appendAudit({ actor, action: 'page.save', target: page.route, details: { version: record.version, blocks: page.blocks.length } });
    return record;
  }

  getPage(route: string): PageDefinition | undefined {
    return this.store.getPage(route);
  }

  listPages(): PageDefinition[] {
    return this.store.listPages();
  }

  pageHistory(route: string): VersionedRecord<PageDefinition>[] {
    return this.store.listPageVersions(route);
  }

  revertPage(route: string, version: number, actor = 'system'): VersionedRecord<PageDefinition> {
    const target = this.store.listPageVersions(route).find((v) => v.version === version);
    if (!target) throw new BadRequestException(`No version ${version} for page '${route}'.`);
    const record = this.store.putPage(target.value, actor);
    this.store.appendAudit({ actor, action: 'page.revert', target: route, details: { revertedTo: version, newVersion: record.version } });
    return record;
  }

  // --- audit -----------------------------------------------------------------

  /** Record an arbitrary governance/data event (used by the Data Gateway). */
  audit(actor: string, action: string, target: string, details?: Record<string, unknown>): AuditEvent {
    return this.store.appendAudit({ actor, action, target, details });
  }

  listAudit(filter?: { target?: string; actor?: string; action?: string }): AuditEvent[] {
    return this.store.listAudit(filter);
  }
}
