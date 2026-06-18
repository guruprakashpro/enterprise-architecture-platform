import type { DataSource, ExecResult, QueryRequest, QueryResult, Role } from '@platform/shared';
import type { DataClient } from './types';

/** Talks to the NestJS backend. Role is sent as the `x-role` header. */
export class HttpDataClient implements DataClient {
  constructor(
    public readonly role: Role = 'editor',
    private readonly baseUrl = '/',
  ) {}

  private async req<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(this.baseUrl.replace(/\/$/, '') + path, {
      method,
      headers: { 'content-type': 'application/json', 'x-role': this.role },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`${res.status} ${res.statusText}: ${text}`);
    }
    return res.json() as Promise<T>;
  }

  getCatalog() {
    return this.req<DataSource[]>('GET', '/api/catalog');
  }
  query(sourceId: string, q: QueryRequest) {
    return this.req<QueryResult>('POST', `/api/data/${sourceId}/query`, q);
  }
  findByPk(sourceId: string, pk: string | number) {
    return this.req<Record<string, unknown>>('GET', `/api/data/${sourceId}/${pk}`);
  }
  create(sourceId: string, payload: Record<string, unknown>) {
    return this.req<Record<string, unknown>>('POST', `/api/data/${sourceId}`, payload);
  }
  update(sourceId: string, pk: string | number, payload: Record<string, unknown>) {
    return this.req<Record<string, unknown>>('PATCH', `/api/data/${sourceId}/${pk}`, payload);
  }
  remove(sourceId: string, pk: string | number) {
    return this.req<{ deleted: true; id: string | number }>('DELETE', `/api/data/${sourceId}/${pk}`);
  }
  exec(sourceId: string, args: Record<string, unknown>) {
    return this.req<ExecResult>('POST', `/api/exec/${sourceId}`, args);
  }
}
