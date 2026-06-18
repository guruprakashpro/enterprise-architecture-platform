import type { DataSource, ExecResult, QueryRequest, QueryResult, Role } from '@platform/shared';

/**
 * Abstraction the components depend on. Two implementations exist:
 *  - HttpDataClient   — talks to the NestJS backend.
 *  - InMemoryDataClient — self-contained fixtures for the standalone demo & tests.
 * Components never care which one they get.
 */
export interface DataClient {
  getCatalog(): Promise<DataSource[]>;
  query(sourceId: string, req: QueryRequest): Promise<QueryResult>;
  findByPk(sourceId: string, pk: string | number): Promise<Record<string, unknown>>;
  create(sourceId: string, payload: Record<string, unknown>): Promise<Record<string, unknown>>;
  update(sourceId: string, pk: string | number, payload: Record<string, unknown>): Promise<Record<string, unknown>>;
  remove(sourceId: string, pk: string | number): Promise<{ deleted: true; id: string | number }>;
  exec(sourceId: string, args: Record<string, unknown>): Promise<ExecResult>;
  readonly role: Role;
}
