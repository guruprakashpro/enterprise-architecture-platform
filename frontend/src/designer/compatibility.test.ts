import { describe, expect, it } from 'vitest';
import { buildFixtureCatalog } from '../client/memory-client';
import { compatibleComponents, defaultConfig, makeBlock } from './compatibility';

const catalog = buildFixtureCatalog();
const products = catalog.find((s) => s.id === 'public.products')!;
const orders = catalog.find((s) => s.id === 'public.orders')!;
const proc = catalog.find((s) => s.id === 'public.recalc_customer_loyalty')!;

describe('compatibleComponents', () => {
  it('offers grid/detail/kpi/form for a writable table', () => {
    expect(compatibleComponents(products)).toEqual(expect.arrayContaining(['DataGrid', 'DetailView', 'KPI', 'Form']));
  });

  it('omits Form when the table forbids create and update', () => {
    // orders fixture allows update but not create -> Form still offered.
    // Make a fully read-only clone to assert Form is dropped.
    const readOnly = { ...orders, capabilities: { ...orders.capabilities, create: false, update: false } };
    expect(compatibleComponents(readOnly)).not.toContain('Form');
    expect(compatibleComponents(readOnly)).toContain('DataGrid');
  });

  it('offers ProcedureRunner + KPI for an executable routine, never DataGrid/Form', () => {
    const comps = compatibleComponents(proc);
    expect(comps).toContain('ProcedureRunner');
    expect(comps).toContain('KPI');
    expect(comps).not.toContain('DataGrid');
    expect(comps).not.toContain('Form');
  });

  it('never offers LookupSelect as a page block', () => {
    expect(compatibleComponents(products)).not.toContain('LookupSelect');
  });
});

describe('defaultConfig / makeBlock', () => {
  it('seeds a DataGrid with up to 6 non-json columns', () => {
    const cfg = defaultConfig('DataGrid', products)!;
    expect(cfg.columns!.length).toBeLessThanOrEqual(6);
    expect(cfg.pageSize).toBe(10);
  });

  it('produces a block with a unique id, source and default config', () => {
    const a = makeBlock('DataGrid', products);
    const b = makeBlock('DataGrid', products);
    expect(a.id).not.toBe(b.id);
    expect(a.sourceId).toBe('public.products');
    expect(a.config?.columns).toBeDefined();
  });
});
