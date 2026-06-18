import type { PageDefinition, SourceOverride } from '@platform/shared';

/** An immutable, versioned snapshot of a repository record. */
export interface VersionedRecord<T> {
  key: string;
  version: number;
  value: T;
  updatedAt: string;
  updatedBy: string;
}

/** A single append-only audit event. */
export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  /** e.g. 'override.update', 'page.save', 'data.create', 'data.delete', 'exec'. */
  action: string;
  /** Affected resource, e.g. 'public.products' or '/store-admin'. */
  target: string;
  details?: Record<string, unknown>;
}

/**
 * Persistence port for the Architecture Repository. The in-memory adapter is the
 * default (runs everywhere, used by tests); the Postgres adapter implements the
 * same contract for real deployments. Swapping adapters changes nothing above.
 */
export interface RepositoryStore {
  // --- Source overrides (versioned) ---
  putOverride(key: string, value: SourceOverride, actor: string): VersionedRecord<SourceOverride>;
  getOverride(key: string): SourceOverride | undefined;
  getAllOverrides(): Record<string, SourceOverride>;
  listOverrideVersions(key: string): VersionedRecord<SourceOverride>[];

  // --- Page definitions (versioned) ---
  putPage(value: PageDefinition, actor: string): VersionedRecord<PageDefinition>;
  getPage(route: string): PageDefinition | undefined;
  listPages(): PageDefinition[];
  listPageVersions(route: string): VersionedRecord<PageDefinition>[];

  // --- Audit log (append-only) ---
  appendAudit(event: Omit<AuditEvent, 'id' | 'at'>): AuditEvent;
  listAudit(filter?: { target?: string; actor?: string; action?: string }): AuditEvent[];
}

/** DI token for the active {@link RepositoryStore} implementation. */
export const REPOSITORY_STORE = Symbol('REPOSITORY_STORE');
