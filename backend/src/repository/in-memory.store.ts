import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { PageDefinition, SourceOverride } from '@platform/shared';
import type { AuditEvent, RepositoryStore, VersionedRecord } from './repository.types';

/**
 * Default {@link RepositoryStore}. Keeps every write as an immutable version and
 * an append-only audit trail in memory. Mirrors exactly what the Postgres adapter
 * persists, so behavior is identical in tests and against a real database.
 */
@Injectable()
export class InMemoryRepositoryStore implements RepositoryStore {
  private overrideVersions = new Map<string, VersionedRecord<SourceOverride>[]>();
  private pageVersions = new Map<string, VersionedRecord<PageDefinition>[]>();
  private audit: AuditEvent[] = [];

  // --- overrides -------------------------------------------------------------

  putOverride(key: string, value: SourceOverride, actor: string): VersionedRecord<SourceOverride> {
    const history = this.overrideVersions.get(key) ?? [];
    const record: VersionedRecord<SourceOverride> = {
      key,
      version: history.length + 1,
      value: structuredClone(value),
      updatedAt: new Date().toISOString(),
      updatedBy: actor,
    };
    history.push(record);
    this.overrideVersions.set(key, history);
    return record;
  }

  getOverride(key: string): SourceOverride | undefined {
    const history = this.overrideVersions.get(key);
    return history?.length ? structuredClone(history[history.length - 1].value) : undefined;
  }

  getAllOverrides(): Record<string, SourceOverride> {
    const out: Record<string, SourceOverride> = {};
    for (const [key, history] of this.overrideVersions) {
      if (history.length) out[key] = structuredClone(history[history.length - 1].value);
    }
    return out;
  }

  listOverrideVersions(key: string): VersionedRecord<SourceOverride>[] {
    return structuredClone(this.overrideVersions.get(key) ?? []);
  }

  // --- pages -----------------------------------------------------------------

  putPage(value: PageDefinition, actor: string): VersionedRecord<PageDefinition> {
    const history = this.pageVersions.get(value.route) ?? [];
    const record: VersionedRecord<PageDefinition> = {
      key: value.route,
      version: history.length + 1,
      value: structuredClone(value),
      updatedAt: new Date().toISOString(),
      updatedBy: actor,
    };
    history.push(record);
    this.pageVersions.set(value.route, history);
    return record;
  }

  getPage(route: string): PageDefinition | undefined {
    const history = this.pageVersions.get(route);
    return history?.length ? structuredClone(history[history.length - 1].value) : undefined;
  }

  listPages(): PageDefinition[] {
    return [...this.pageVersions.values()].filter((h) => h.length).map((h) => structuredClone(h[h.length - 1].value));
  }

  listPageVersions(route: string): VersionedRecord<PageDefinition>[] {
    return structuredClone(this.pageVersions.get(route) ?? []);
  }

  // --- audit -----------------------------------------------------------------

  appendAudit(event: Omit<AuditEvent, 'id' | 'at'>): AuditEvent {
    const full: AuditEvent = { id: randomUUID(), at: new Date().toISOString(), ...event };
    this.audit.push(full);
    return full;
  }

  listAudit(filter?: { target?: string; actor?: string; action?: string }): AuditEvent[] {
    return this.audit
      .filter((e) => (filter?.target ? e.target === filter.target : true))
      .filter((e) => (filter?.actor ? e.actor === filter.actor : true))
      .filter((e) => (filter?.action ? e.action === filter.action : true))
      .slice()
      .reverse(); // newest first
  }
}
