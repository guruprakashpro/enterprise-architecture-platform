import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Pool } from 'pg';
import type { PageDefinition, SourceOverride } from '@platform/shared';
import type { AuditEvent, RepositoryStore, VersionedRecord } from './repository.types';

/**
 * PostgreSQL-backed Architecture Repository for real deployments.
 *
 * The {@link RepositoryStore} port is synchronous because repository content is
 * config-scale (overrides + page definitions), small and read-hot — not
 * transactional data. So this adapter keeps a hydrated, in-process **write-through
 * cache**: it loads all versions at startup, serves reads from memory, and
 * persists each write to Postgres (append-only) while updating the cache. Writes
 * that fail to persist surface via `onPersistError` rather than corrupting reads.
 *
 * Not exercised by the in-memory test suite (requires a live database); wired in
 * only when `DATABASE_URL` is set. See `migrations/001_architecture_repository.sql`.
 */
export class PgRepositoryStore implements RepositoryStore {
  private overrideVersions = new Map<string, VersionedRecord<SourceOverride>[]>();
  private pageVersions = new Map<string, VersionedRecord<PageDefinition>[]>();
  private audit: AuditEvent[] = [];

  constructor(
    private readonly pool: Pool,
    private readonly onPersistError: (err: unknown) => void = (e) => console.error('[repository] persist failed', e),
  ) {}

  /** Apply the schema and load all existing versions into the cache. Call once at boot. */
  async init(): Promise<void> {
    const ddl = readFileSync(join(__dirname, 'migrations', '001_architecture_repository.sql'), 'utf8');
    await this.pool.query(ddl);

    const ov = await this.pool.query('SELECT source_id, version, value, updated_at, updated_by FROM architecture_override ORDER BY source_id, version');
    for (const r of ov.rows) {
      const list = this.overrideVersions.get(r.source_id) ?? [];
      list.push({ key: r.source_id, version: r.version, value: r.value, updatedAt: new Date(r.updated_at).toISOString(), updatedBy: r.updated_by });
      this.overrideVersions.set(r.source_id, list);
    }

    const pg = await this.pool.query('SELECT route, version, value, updated_at, updated_by FROM architecture_page ORDER BY route, version');
    for (const r of pg.rows) {
      const list = this.pageVersions.get(r.route) ?? [];
      list.push({ key: r.route, version: r.version, value: r.value, updatedAt: new Date(r.updated_at).toISOString(), updatedBy: r.updated_by });
      this.pageVersions.set(r.route, list);
    }

    const al = await this.pool.query('SELECT id, at, actor, action, target, details FROM audit_log ORDER BY at');
    this.audit = al.rows.map((r) => ({ id: r.id, at: new Date(r.at).toISOString(), actor: r.actor, action: r.action, target: r.target, details: r.details ?? undefined }));
  }

  private persist(sql: string, params: unknown[]): void {
    this.pool.query(sql, params).catch(this.onPersistError);
  }

  // --- overrides -------------------------------------------------------------

  putOverride(key: string, value: SourceOverride, actor: string): VersionedRecord<SourceOverride> {
    const history = this.overrideVersions.get(key) ?? [];
    const record: VersionedRecord<SourceOverride> = { key, version: history.length + 1, value, updatedAt: new Date().toISOString(), updatedBy: actor };
    history.push(record);
    this.overrideVersions.set(key, history);
    this.persist('INSERT INTO architecture_override (source_id, version, value, updated_at, updated_by) VALUES ($1,$2,$3,$4,$5)', [key, record.version, record.value, record.updatedAt, actor]);
    return record;
  }

  getOverride(key: string): SourceOverride | undefined {
    const h = this.overrideVersions.get(key);
    return h?.length ? h[h.length - 1].value : undefined;
  }

  getAllOverrides(): Record<string, SourceOverride> {
    const out: Record<string, SourceOverride> = {};
    for (const [k, h] of this.overrideVersions) if (h.length) out[k] = h[h.length - 1].value;
    return out;
  }

  listOverrideVersions(key: string): VersionedRecord<SourceOverride>[] {
    return this.overrideVersions.get(key) ?? [];
  }

  // --- pages -----------------------------------------------------------------

  putPage(value: PageDefinition, actor: string): VersionedRecord<PageDefinition> {
    const history = this.pageVersions.get(value.route) ?? [];
    const record: VersionedRecord<PageDefinition> = { key: value.route, version: history.length + 1, value, updatedAt: new Date().toISOString(), updatedBy: actor };
    history.push(record);
    this.pageVersions.set(value.route, history);
    this.persist('INSERT INTO architecture_page (route, version, value, updated_at, updated_by) VALUES ($1,$2,$3,$4,$5)', [value.route, record.version, record.value, record.updatedAt, actor]);
    return record;
  }

  getPage(route: string): PageDefinition | undefined {
    const h = this.pageVersions.get(route);
    return h?.length ? h[h.length - 1].value : undefined;
  }

  listPages(): PageDefinition[] {
    return [...this.pageVersions.values()].filter((h) => h.length).map((h) => h[h.length - 1].value);
  }

  listPageVersions(route: string): VersionedRecord<PageDefinition>[] {
    return this.pageVersions.get(route) ?? [];
  }

  // --- audit -----------------------------------------------------------------

  appendAudit(event: Omit<AuditEvent, 'id' | 'at'>): AuditEvent {
    const full: AuditEvent = { id: randomUUID(), at: new Date().toISOString(), ...event };
    this.audit.push(full);
    this.persist('INSERT INTO audit_log (id, at, actor, action, target, details) VALUES ($1,$2,$3,$4,$5,$6)', [full.id, full.at, full.actor, full.action, full.target, full.details ?? null]);
    return full;
  }

  listAudit(filter?: { target?: string; actor?: string; action?: string }): AuditEvent[] {
    return this.audit
      .filter((e) => (filter?.target ? e.target === filter.target : true))
      .filter((e) => (filter?.actor ? e.actor === filter.actor : true))
      .filter((e) => (filter?.action ? e.action === filter.action : true))
      .slice()
      .reverse();
  }
}
