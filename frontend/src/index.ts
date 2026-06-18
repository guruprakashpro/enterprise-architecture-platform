// Public surface of @platform/ui — what a consuming app imports.
export { PlatformProvider, usePlatform } from './context';
export { Renderer } from './components/Renderer';
export { DataGrid } from './components/DataGrid';
export { Form } from './components/Form';
export { DetailView } from './components/DetailView';
export { ProcedureRunner } from './components/ProcedureRunner';
export { KPI } from './components/KPI';
export { LookupSelect } from './components/LookupSelect';
export { COMPONENT_REGISTRY } from './components/registry';
export { Designer } from './designer/Designer';
export { compatibleComponents, defaultConfig, makeBlock } from './designer/compatibility';
export { HttpDataClient } from './client/http-client';
export { InMemoryDataClient, buildFixtureCatalog } from './client/memory-client';
export type { DataClient } from './client/types';
