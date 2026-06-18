import { Injectable } from '@nestjs/common';
import { buildField, humanize } from '@platform/shared';
import type { DataSource, Param, Relation } from '@platform/shared';
import { MockPostgresProvider } from './mock-postgres.provider';

/**
 * Turns the raw schema exposed by the database provider into the normalized
 * {@link DataSource} catalog the rest of the platform consumes. This is the only
 * place that knows about `RawTable` / `RawRoutine` shapes.
 */
@Injectable()
export class IntrospectionService {
  constructor(private readonly db: MockPostgresProvider) {}

  introspect(): DataSource[] {
    return [...this.introspectTables(), ...this.introspectRoutines()];
  }

  private introspectTables(): DataSource[] {
    const tables = this.db.getTables();
    return tables.map((t) => {
      const fields = t.columns.map(buildField);
      const relations: Relation[] = [];

      // belongsTo from this table's FK columns.
      for (const col of t.columns) {
        if (col.references) {
          relations.push({
            kind: 'belongsTo',
            localField: col.name,
            target: col.references.source,
            targetField: col.references.field,
          });
        }
      }
      // hasMany from other tables pointing back at this one.
      for (const other of tables) {
        for (const col of other.columns) {
          if (col.references?.source === `${t.schema}.${t.name}`) {
            relations.push({
              kind: 'hasMany',
              localField: t.primaryKey[0],
              target: `${other.schema}.${other.name}`,
              targetField: col.name,
            });
          }
        }
      }

      return {
        id: `${t.schema}.${t.name}`,
        kind: t.kind,
        schema: t.schema,
        name: t.name,
        label: humanize(t.name),
        description: t.description,
        capabilities: { read: true, create: t.kind === 'table', update: t.kind === 'table', delete: t.kind === 'table', execute: false },
        primaryKey: t.primaryKey,
        fields,
        relations,
      } satisfies DataSource;
    });
  }

  private introspectRoutines(): DataSource[] {
    return this.db.getRoutines().map((r) => {
      const params: Param[] = r.params.map((p) => {
        const field = buildField({ name: p.name, dataType: p.dataType, nullable: !p.required, isPrimaryKey: false, isGenerated: false, enumValues: p.enumValues });
        return {
          name: p.name,
          dbType: p.dataType,
          uiType: field.uiType,
          required: p.required,
          enumValues: p.enumValues,
        };
      });

      return {
        id: `${r.schema}.${r.name}`,
        kind: r.kind,
        schema: r.schema,
        name: r.name,
        label: humanize(r.name),
        description: r.description,
        capabilities: { read: false, create: false, update: false, delete: false, execute: true },
        primaryKey: [],
        fields: r.resultColumns.map(buildField),
        params,
        relations: [],
      } satisfies DataSource;
    });
  }
}
