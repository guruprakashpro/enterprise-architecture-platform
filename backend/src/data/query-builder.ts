import { BadRequestException } from '@nestjs/common';
import type { DataSource, Field, FilterClause, QueryRequest } from '@platform/shared';

/**
 * Pure query logic for the Data Gateway. In a real Postgres deployment these
 * functions would emit *parameterized* SQL; here they operate on in-memory rows.
 * The crucial security property is the same either way: every field identifier is
 * validated against the source's allow-list, and values are never interpolated
 * into a query string. Unknown identifiers are rejected, not passed through.
 */

type Row = Record<string, unknown>;

function fieldOrThrow(source: DataSource, name: string): Field {
  const field = source.fields.find((f) => f.name === name);
  if (!field) {
    throw new BadRequestException(`Unknown field '${name}' on source '${source.id}'.`);
  }
  return field;
}

function matches(row: Row, clause: FilterClause, source: DataSource): boolean {
  fieldOrThrow(source, clause.field); // allow-list check
  const v = row[clause.field];
  const target = clause.value;
  switch (clause.op) {
    case 'eq': return v === target;
    case 'neq': return v !== target;
    case 'gt': return (v as number) > (target as number);
    case 'gte': return (v as number) >= (target as number);
    case 'lt': return (v as number) < (target as number);
    case 'lte': return (v as number) <= (target as number);
    case 'like': return String(v ?? '').toLowerCase().includes(String(target ?? '').toLowerCase());
    case 'in': return Array.isArray(target) && target.includes(v);
    case 'is_null': return v === null || v === undefined;
    case 'not_null': return v !== null && v !== undefined;
    default: throw new BadRequestException(`Unsupported operator '${(clause as FilterClause).op}'.`);
  }
}

export interface BuiltQuery {
  rows: Row[];
  total: number;
  page: number;
  pageSize: number;
}

export function runQuery(source: DataSource, all: Row[], req: QueryRequest): BuiltQuery {
  let rows = all;

  if (req.filters?.length) {
    rows = rows.filter((r) => req.filters!.every((f) => matches(r, f, source)));
  }

  if (req.sort) {
    const field = fieldOrThrow(source, req.sort.field);
    const dir = req.sort.dir === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => compare(a[field.name], b[field.name]) * dir);
  }

  const total = rows.length;
  const page = Math.max(1, req.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, req.pageSize ?? 25));
  const start = (page - 1) * pageSize;
  rows = rows.slice(start, start + pageSize);

  return { rows, total, page, pageSize };
}

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

/**
 * Validate a write payload against field metadata and return a clean object
 * containing only writable fields (no PK / generated columns on create).
 */
export function validateWrite(source: DataSource, payload: Row, mode: 'create' | 'update'): Row {
  const clean: Row = {};
  const writable = source.fields.filter((f) => !f.isGenerated && !(mode === 'create' && f.isPrimaryKey));

  // Reject unknown keys outright (allow-list).
  for (const key of Object.keys(payload)) {
    if (!source.fields.some((f) => f.name === key)) {
      throw new BadRequestException(`Unknown field '${key}' on source '${source.id}'.`);
    }
  }

  for (const f of writable) {
    const present = Object.prototype.hasOwnProperty.call(payload, f.name);
    if (!present) {
      if (mode === 'create' && !f.nullable) {
        throw new BadRequestException(`Field '${f.name}' is required.`);
      }
      continue;
    }
    clean[f.name] = coerceAndCheck(f, payload[f.name]);
  }
  return clean;
}

function coerceAndCheck(field: Field, value: unknown): unknown {
  if (value === null || value === undefined) {
    if (!field.nullable) throw new BadRequestException(`Field '${field.name}' cannot be null.`);
    return null;
  }
  switch (field.uiType) {
    case 'number':
    case 'money': {
      const n = Number(value);
      if (Number.isNaN(n)) throw new BadRequestException(`Field '${field.name}' must be a number.`);
      return n;
    }
    case 'boolean':
      return Boolean(value);
    case 'enum':
      if (field.enumValues && !field.enumValues.includes(String(value))) {
        throw new BadRequestException(`Field '${field.name}' must be one of: ${field.enumValues.join(', ')}.`);
      }
      return value;
    case 'text':
    case 'longtext': {
      const s = String(value);
      if (field.maxLength && s.length > field.maxLength) {
        throw new BadRequestException(`Field '${field.name}' exceeds max length ${field.maxLength}.`);
      }
      return s;
    }
    default:
      return value;
  }
}
