import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { DataSource, ExecResult, QueryRequest, QueryResult } from '@platform/shared';
import { CatalogService } from '../catalog/catalog.service';
import { MockPostgresProvider } from '../introspection/mock-postgres.provider';
import { ArchitectureRepositoryService } from '../repository/architecture-repository.service';
import { runQuery, validateWrite } from './query-builder';

type Row = Record<string, unknown>;

/**
 * The single, audited runtime for all data access. Every read/write/exec flows
 * through here, so capability checks, the field allow-list, and the **audit
 * trail** live in one place rather than being scattered across generated
 * endpoints. Mutations and executions are recorded to the Architecture
 * Repository's audit log for full traceability.
 */
@Injectable()
export class DataGatewayService {
  constructor(
    private readonly catalog: CatalogService,
    private readonly db: MockPostgresProvider,
    private readonly repo: ArchitectureRepositoryService,
  ) {}

  query(sourceId: string, req: QueryRequest): QueryResult {
    const source = this.requireCapability(sourceId, 'read');
    const { rows, total, page, pageSize } = runQuery(source, this.db.rows(sourceId), req);
    return { rows, total, page, pageSize };
  }

  findByPk(sourceId: string, pk: string | number): Row {
    const source = this.requireCapability(sourceId, 'read');
    const row = this.locate(source, pk);
    if (!row) throw new NotFoundException(`No ${source.label} with id ${pk}.`);
    return row;
  }

  create(sourceId: string, payload: Row, actor = 'system'): Row {
    const source = this.requireCapability(sourceId, 'create');
    const clean = validateWrite(source, payload, 'create');
    const pkField = this.singlePk(source);
    const row: Row = { ...clean, [pkField]: this.db.nextId(sourceId) };
    // Fill generated timestamp columns.
    for (const f of source.fields) {
      if (f.isGenerated && f.uiType === 'datetime' && row[f.name] === undefined) {
        row[f.name] = new Date().toISOString();
      }
    }
    this.db.rows(sourceId).push(row);
    this.repo.audit(actor, 'data.create', sourceId, { id: row[pkField] });
    return row;
  }

  update(sourceId: string, pk: string | number, payload: Row, actor = 'system'): Row {
    const source = this.requireCapability(sourceId, 'update');
    const row = this.locate(source, pk);
    if (!row) throw new NotFoundException(`No ${source.label} with id ${pk}.`);
    const clean = validateWrite(source, payload, 'update');
    Object.assign(row, clean);
    this.repo.audit(actor, 'data.update', sourceId, { id: pk, fields: Object.keys(clean) });
    return row;
  }

  remove(sourceId: string, pk: string | number, actor = 'system'): { deleted: true; id: string | number } {
    const source = this.requireCapability(sourceId, 'delete');
    const rows = this.db.rows(sourceId);
    const pkField = this.singlePk(source);
    const idx = rows.findIndex((r) => String(r[pkField]) === String(pk));
    if (idx === -1) throw new NotFoundException(`No ${source.label} with id ${pk}.`);
    rows.splice(idx, 1);
    this.repo.audit(actor, 'data.delete', sourceId, { id: pk });
    return { deleted: true, id: pk };
  }

  exec(sourceId: string, args: Record<string, unknown>, actor = 'system'): ExecResult {
    const source = this.requireCapability(sourceId, 'execute');
    this.checkParams(source, args);
    const rows = this.db.execRoutine(source.name, args);
    this.repo.audit(actor, 'exec', sourceId, { args });
    return { rows, rowCount: rows.length };
  }

  // ---- helpers --------------------------------------------------------------

  private requireCapability(sourceId: string, cap: keyof DataSource['capabilities']): DataSource {
    const source = this.catalog.get(sourceId); // throws if not exposed
    if (!source.capabilities[cap]) {
      throw new ForbiddenException(`Source '${sourceId}' does not allow '${cap}'.`);
    }
    return source;
  }

  private checkParams(source: DataSource, args: Record<string, unknown>): void {
    for (const p of source.params ?? []) {
      if (p.required && (args[p.name] === undefined || args[p.name] === null)) {
        throw new BadRequestException(`Missing required parameter '${p.name}'.`);
      }
    }
  }

  private singlePk(source: DataSource): string {
    if (source.primaryKey.length !== 1) {
      throw new BadRequestException(`Source '${source.id}' must have a single-column primary key.`);
    }
    return source.primaryKey[0];
  }

  private locate(source: DataSource, pk: string | number): Row | undefined {
    const pkField = this.singlePk(source);
    return this.db.rows(source.id).find((r) => String(r[pkField]) === String(pk));
  }
}
