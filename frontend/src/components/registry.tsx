import React from 'react';
import type { BlockDefinition, ComponentKey, DataSource } from '@platform/shared';
import { DataGrid } from './DataGrid';
import { Form } from './Form';
import { DetailView } from './DetailView';
import { ProcedureRunner } from './ProcedureRunner';
import { KPI } from './KPI';

export interface BlockProps {
  source: DataSource;
  config?: BlockDefinition['config'];
}

/** Maps a metadata component key to a concrete React component. */
export const COMPONENT_REGISTRY: Record<ComponentKey, React.ComponentType<BlockProps>> = {
  DataGrid,
  Form,
  DetailView,
  ProcedureRunner,
  KPI,
  // LookupSelect is a field-level component, not a page block; expose a no-op block.
  LookupSelect: () => <em>LookupSelect is used inside forms.</em>,
};
