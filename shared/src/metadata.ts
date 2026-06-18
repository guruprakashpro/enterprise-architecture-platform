/**
 * Shared metadata model — the contract between backend introspection and the
 * frontend component library. Both apps import these types so a DataSource
 * produced by the backend renders correctly without any glue code.
 */

/** How a column/parameter should be rendered & validated in the UI. */
export type UiType =
  | 'text'
  | 'longtext'
  | 'number'
  | 'money'
  | 'boolean'
  | 'date'
  | 'datetime'
  | 'enum'
  | 'json'
  | 'fk-ref'
  | 'uuid';

/** Registry keys for components the frontend knows how to mount. */
export type ComponentKey =
  | 'DataGrid'
  | 'Form'
  | 'DetailView'
  | 'LookupSelect'
  | 'ProcedureRunner'
  | 'KPI';

export type DataSourceKind = 'table' | 'view' | 'procedure' | 'function';

export interface Capabilities {
  read: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
  execute: boolean;
}

export interface FieldReference {
  /** Referenced data source id, e.g. "public.customers". */
  source: string;
  /** Referenced column, e.g. "id". */
  field: string;
  /** Column to show as the human label when picking, e.g. "name". */
  displayField?: string;
}

export interface Field {
  name: string;
  label: string;
  /** Raw Postgres type, e.g. "varchar", "int4", "timestamptz", "numeric". */
  dbType: string;
  uiType: UiType;
  nullable: boolean;
  isPrimaryKey: boolean;
  /** Identity / default-generated — hidden on create forms. */
  isGenerated: boolean;
  maxLength?: number;
  enumValues?: string[];
  references?: FieldReference;
  /** Default component used to render this field; developer-overridable. */
  defaultComponent: 'text' | 'number' | 'currency' | 'date' | 'datetime' | 'switch' | 'select' | 'json' | 'lookup';
}

export interface Param {
  name: string;
  dbType: string;
  uiType: UiType;
  required: boolean;
  defaultValue?: unknown;
  enumValues?: string[];
}

export interface Relation {
  kind: 'belongsTo' | 'hasMany';
  /** Local field(s) on this source. */
  localField: string;
  /** Target source id and field. */
  target: string;
  targetField: string;
}

export interface DataSource {
  /** Stable slug "schema.name". */
  id: string;
  kind: DataSourceKind;
  schema: string;
  name: string;
  label: string;
  description?: string;
  capabilities: Capabilities;
  primaryKey: string[];
  fields: Field[];
  /** Only present for procedures/functions. */
  params?: Param[];
  relations: Relation[];
}

/**
 * Developer override layer — merged on top of introspected sources so manual
 * customizations survive a re-introspection. Keyed by source id.
 */
export interface SourceOverride {
  label?: string;
  description?: string;
  /** Hide these fields from the effective metadata entirely. */
  hiddenFields?: string[];
  /** Per-field overrides keyed by field name. */
  fields?: Record<string, Partial<Pick<Field, 'label' | 'uiType' | 'defaultComponent'>>>;
  /** Override capabilities, e.g. make a source read-only. */
  capabilities?: Partial<Capabilities>;
  /** Mark a source as exposed to the runtime. Unexposed sources are not queryable. */
  exposed?: boolean;
  /**
   * Tombstone: a developer hard-delete in the workspace tier. When the effective
   * (base+workspace) override resolves to deleted, the source is removed from the
   * merged result entirely. The immutable base is never mutated by this.
   */
  deleted?: boolean;
}

/** The two layers of the platform. `base` is the immutable consumer baseline. */
export type Tier = 'base' | 'workspace';

/** Which projection of the catalog to resolve. */
export type CatalogView = 'consumer' | 'developer';

// ---------------------------------------------------------------------------
// Page definitions — what the Designer produces and the Renderer consumes.
// ---------------------------------------------------------------------------

export interface BlockDefinition {
  id: string;
  component: ComponentKey;
  sourceId: string;
  config?: {
    columns?: string[];
    pageSize?: number;
    defaultSort?: { field: string; dir: 'asc' | 'desc' };
    title?: string;
    confirm?: boolean;
    [key: string]: unknown;
  };
}

export interface PageDefinition {
  route: string;
  title: string;
  blocks: BlockDefinition[];
}

// ---------------------------------------------------------------------------
// Data Gateway request/response contracts.
// ---------------------------------------------------------------------------

export type FilterOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'like'
  | 'in'
  | 'is_null'
  | 'not_null';

export interface FilterClause {
  field: string;
  op: FilterOperator;
  value?: unknown;
}

export interface QueryRequest {
  page?: number;
  pageSize?: number;
  sort?: { field: string; dir: 'asc' | 'desc' };
  filters?: FilterClause[];
}

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ExecResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export type Role = 'admin' | 'editor' | 'viewer';
