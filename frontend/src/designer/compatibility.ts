import type { ComponentKey, DataSource, BlockDefinition } from '@platform/shared';

/**
 * Pure rules deciding which page components can bind to a given data source.
 * Kept separate from the UI so it is trivially testable and reusable.
 */
export function compatibleComponents(source: DataSource): ComponentKey[] {
  const out: ComponentKey[] = [];
  const isTable = source.kind === 'table' || source.kind === 'view';

  if (isTable && source.capabilities.read) {
    out.push('DataGrid', 'DetailView', 'KPI');
    if (source.capabilities.create || source.capabilities.update) out.push('Form');
  }
  if (source.capabilities.execute) {
    out.push('ProcedureRunner', 'KPI');
  }
  // De-dupe while preserving order.
  return [...new Set(out)];
}

/** Sensible default config when a block is first dropped onto the canvas. */
export function defaultConfig(component: ComponentKey, source: DataSource): BlockDefinition['config'] {
  switch (component) {
    case 'DataGrid':
      return {
        title: source.label,
        columns: source.fields.filter((f) => f.uiType !== 'json').slice(0, 6).map((f) => f.name),
        pageSize: 10,
      };
    case 'Form':
    case 'DetailView':
      return { title: source.label };
    case 'KPI':
      return { title: source.label };
    case 'ProcedureRunner':
      return { title: source.label, confirm: source.kind === 'procedure' };
    default:
      return {};
  }
}

let counter = 0;
export function makeBlock(component: ComponentKey, source: DataSource): BlockDefinition {
  return {
    id: `block-${component}-${source.name}-${++counter}`,
    component,
    sourceId: source.id,
    config: defaultConfig(component, source),
  };
}
