import type { RawColumn } from '@platform/shared';

/** A table/view as a database introspection query would return it. */
export interface RawTable {
  schema: string;
  name: string;
  kind: 'table' | 'view';
  description?: string;
  columns: RawColumn[];
  primaryKey: string[];
}

/** A stored procedure/function signature + the shape of its result set. */
export interface RawRoutine {
  schema: string;
  name: string;
  kind: 'procedure' | 'function';
  description?: string;
  params: { name: string; dataType: string; required: boolean; enumValues?: string[] }[];
  resultColumns: RawColumn[];
}

export type Row = Record<string, unknown>;
