import React, { useMemo, useState } from 'react';
import type { PageDefinition, Role } from '@platform/shared';
import { PlatformProvider } from '../context';
import { Renderer } from '../components/Renderer';
import { DataGrid } from '../components/DataGrid';
import { Form } from '../components/Form';
import { InMemoryDataClient } from '../client/memory-client';
import { HttpDataClient } from '../client/http-client';
import { Designer } from '../designer/Designer';

const STORE_ADMIN: PageDefinition = {
  route: '/store-admin',
  title: 'Store Admin',
  blocks: [
    { id: 'kpi-low', component: 'KPI', sourceId: 'public.get_low_stock_products', config: { title: 'Low stock (≤10)', threshold: 10 } },
    { id: 'kpi-prod', component: 'KPI', sourceId: 'public.products', config: { title: 'Total products' } },
    { id: 'grid-products', component: 'DataGrid', sourceId: 'public.products', config: { title: 'Products', columns: ['sku', 'name', 'category_id', 'price', 'stock', 'active'], pageSize: 5, defaultSort: { field: 'name', dir: 'asc' } } },
    { id: 'grid-orders', component: 'DataGrid', sourceId: 'public.orders', config: { title: 'Sales Orders', columns: ['id', 'customer_id', 'status', 'total'], pageSize: 5 } },
    { id: 'detail-customer', component: 'DetailView', sourceId: 'public.customers', config: { title: 'Customer detail' } },
    { id: 'proc-loyalty', component: 'ProcedureRunner', sourceId: 'public.recalc_customer_loyalty', config: { title: 'Recalculate loyalty', confirm: true } },
  ],
};

const EA_ARCHITECTURE: PageDefinition = {
  route: '/ea-architecture',
  title: 'Enterprise Architecture — Business Architecture',
  blocks: [
    { id: 'kpi-cap', component: 'KPI', sourceId: 'ea.BusinessCapability', config: { title: 'Business Capabilities' } },
    { id: 'kpi-strat', component: 'KPI', sourceId: 'ea.StrategicElement', config: { title: 'Strategic Elements' } },
    { id: 'grid-cap', component: 'DataGrid', sourceId: 'ea.BusinessCapability', config: { title: 'Business Capabilities', columns: ['EARefID', 'Name', 'CapabilityLevel', 'ParentCapabilityID', 'IsActive'], pageSize: 5 } },
    { id: 'grid-strat', component: 'DataGrid', sourceId: 'ea.StrategicElement', config: { title: 'Strategy & Motivation', columns: ['EARefID', 'Name', 'ElementType', 'ParentStrategicElementID', 'TargetDate'], pageSize: 5 } },
    { id: 'grid-bridge', component: 'DataGrid', sourceId: 'ea.EABridge', config: { title: 'Relationship Engine (EABridge)', columns: ['SourceType', 'SourceReference', 'BridgeType', 'TargetType', 'TargetReference'], pageSize: 5 } },
    { id: 'form-cap', component: 'Form', sourceId: 'ea.BusinessCapability', config: { title: 'New Business Capability' } },
    { id: 'grid-audit', component: 'DataGrid', sourceId: 'ea.AuditHistory', config: { title: 'Audit Ledger', columns: ['EntityType', 'OperationType', 'VersionNo', 'ChangedBy', 'ChangeTimestamp'], pageSize: 5 } },
    { id: 'proc-lineage', component: 'ProcedureRunner', sourceId: 'ea.get_capability_process_lineage', config: { title: 'Capability → Process Lineage' } },
  ],
};

export function App() {
  const [role, setRole] = useState<Role>('editor');
  const [mode, setMode] = useState<'memory' | 'http'>('memory');
  const [view, setView] = useState<'demo' | 'designer' | 'ea'>('ea');

  // New client instance whenever role/mode changes so the catalog reloads.
  const client = useMemo(() => (mode === 'http' ? new HttpDataClient(role, 'http://localhost:3001') : new InMemoryDataClient(role)), [role, mode]);

  return (
    <PlatformProvider client={client} key={`${role}-${mode}`}>
      <div className="pf-app">
        <header className="pf-appbar">
          <strong>⚙︎ Metadata UI Platform</strong>
          <nav className="pf-tabs">
            <button className={`pf-tab${view === 'ea' ? ' pf-active' : ''}`} onClick={() => setView('ea')}>
              EA Platform
            </button>
            <button className={`pf-tab${view === 'demo' ? ' pf-active' : ''}`} onClick={() => setView('demo')}>
              Demo page
            </button>
            <button className={`pf-tab${view === 'designer' ? ' pf-active' : ''}`} onClick={() => setView('designer')}>
              Designer
            </button>
          </nav>
          <div className="pf-appbar-controls">
            <label>
              Source:&nbsp;
              <select value={mode} onChange={(e) => setMode(e.target.value as 'memory' | 'http')}>
                <option value="memory">In-memory (standalone)</option>
                <option value="http">Backend API (localhost:3001)</option>
              </select>
            </label>
            <label>
              Role:&nbsp;
              <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                <option value="viewer">viewer</option>
                <option value="editor">editor</option>
                <option value="admin">admin</option>
              </select>
            </label>
          </div>
        </header>
        <main className="pf-main">
          {view === 'ea' ? (
            <>
              <p className="pf-muted">
                Generated from the Enterprise Architecture Platform schema (TOGAF Business Architecture Subsystem) — 16 tables, the
                EABridge relationship engine, staging gateway and audit ledger, all derived from metadata.
              </p>
              <Renderer page={EA_ARCHITECTURE} />
            </>
          ) : view === 'demo' ? (
            <>
              <p className="pf-muted">
                Everything below is generated from database metadata. Switch the role to see capability-based UI change, or point at
                the live backend.
              </p>
              <Renderer page={STORE_ADMIN} />
              <MasterDetail />
            </>
          ) : (
            <>
              <p className="pf-muted">
                Pick a data source, add compatible components, configure them, and watch the live preview. Export the
                PageDefinition JSON to embed anywhere.
              </p>
              <Designer />
            </>
          )}
        </main>
      </div>
    </PlatformProvider>
  );
}

/** Demonstrates wiring two components together: grid row -> edit form. */
function MasterDetail() {
  const [editing, setEditing] = useState<Record<string, unknown> | undefined>();
  return (
    <section className="pf-page">
      <h2 className="pf-page-title">Master / detail (grid → edit form)</h2>
      <div className="pf-grid-layout">
        <div className="pf-span-2">
          <ProductsGridWithEdit onEdit={setEditing} />
        </div>
        <div className="pf-span-2">
          <EditPanel editing={editing} onDone={() => setEditing(undefined)} />
        </div>
      </div>
    </section>
  );
}

function ProductsGridWithEdit({ onEdit }: { onEdit: (row: Record<string, unknown>) => void }) {
  const { source } = useProducts();
  if (!source) return null;
  return <DataGrid source={source} config={{ title: 'Products (click Edit)', columns: ['sku', 'name', 'price', 'stock'], pageSize: 5 }} onEdit={onEdit} />;
}

function EditPanel({ editing, onDone }: { editing?: Record<string, unknown>; onDone: () => void }) {
  const { source } = useProducts();
  if (!source) return null;
  if (!editing) return <div className="pf-card pf-muted">Select a product to edit.</div>;
  return <Form source={source} initial={editing} config={{ title: `Editing ${editing.name}` }} onSaved={onDone} />;
}

// Tiny helper hook to grab the products source from the catalog.
import { usePlatform } from '../context';
function useProducts() {
  const { getSource } = usePlatform();
  return { source: getSource('public.products') };
}
