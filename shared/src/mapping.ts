/**
 * Single source of truth for mapping a raw Postgres column to a UI type and a
 * default render component. Used by the backend catalog builder; exported so the
 * frontend (and tests) can reason about the same rules.
 */
import type { Field, UiType } from './metadata';

export interface RawColumn {
  name: string;
  /** Normalized Postgres type name, e.g. "varchar", "int4", "numeric", "bool". */
  dataType: string;
  nullable: boolean;
  isPrimaryKey: boolean;
  isGenerated: boolean;
  maxLength?: number;
  enumValues?: string[];
  references?: { source: string; field: string; displayField?: string };
}

// Postgres + Microsoft SQL Server type names are both recognized, so the same
// catalog logic serves a Postgres or an MSSQL backend (the EAP schema is MSSQL).
const NUMERIC_TYPES = new Set([
  'int2', 'int4', 'int8', 'integer', 'smallint', 'bigint', 'numeric', 'decimal', 'real',
  'float4', 'float8', 'double precision',
  'int', 'tinyint', 'bit_int', 'float',
]);
const MONEY_TYPES = new Set(['money', 'smallmoney']);
const TEXT_TYPES = new Set([
  'varchar', 'character varying', 'char', 'character', 'text', 'citext',
  'nvarchar', 'nchar', 'ntext',
]);
const MONEY_HINT = /(price|amount|cost|total|balance|salary|fee|revenue|subtotal|targetvalue)/i;

/** Map a normalized Postgres/SQL Server type (+ column name hints) to a {@link UiType}. */
export function mapUiType(col: RawColumn): UiType {
  if (col.references) return 'fk-ref';
  if (col.enumValues && col.enumValues.length > 0) return 'enum';

  const t = col.dataType.toLowerCase();

  if (t === 'uuid' || t === 'uniqueidentifier') return 'uuid';
  if (t === 'bool' || t === 'boolean' || t === 'bit') return 'boolean';
  if (t === 'date') return 'date';
  if (t.startsWith('timestamp') || t.startsWith('datetime') || t === 'smalldatetime') return 'datetime';
  if (t === 'json' || t === 'jsonb') return 'json';

  if (MONEY_TYPES.has(t)) return 'money';
  if (NUMERIC_TYPES.has(t)) {
    return MONEY_HINT.test(col.name) ? 'money' : 'number';
  }
  if (TEXT_TYPES.has(t)) {
    if (t === 'text' || t === 'citext' || (col.maxLength ?? 0) > 255) return 'longtext';
    return 'text';
  }
  // Unknown — render as text rather than crash.
  return 'text';
}

const COMPONENT_BY_UITYPE: Record<UiType, Field['defaultComponent']> = {
  text: 'text',
  longtext: 'text',
  number: 'number',
  money: 'currency',
  boolean: 'switch',
  date: 'date',
  datetime: 'datetime',
  enum: 'select',
  json: 'json',
  'fk-ref': 'lookup',
  uuid: 'text',
};

/** Default render component for a UI type. */
export function defaultComponent(uiType: UiType): Field['defaultComponent'] {
  return COMPONENT_BY_UITYPE[uiType];
}

/** Humanize a snake_case identifier: "created_at" -> "Created At". */
export function humanize(identifier: string): string {
  return identifier
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bId\b/g, 'ID');
}

/** Build a full {@link Field} from a raw column. */
export function buildField(col: RawColumn): Field {
  const uiType = mapUiType(col);
  return {
    name: col.name,
    label: humanize(col.name),
    dbType: col.dataType,
    uiType,
    nullable: col.nullable,
    isPrimaryKey: col.isPrimaryKey,
    isGenerated: col.isGenerated,
    maxLength: col.maxLength,
    enumValues: col.enumValues,
    references: col.references,
    defaultComponent: defaultComponent(uiType),
  };
}
