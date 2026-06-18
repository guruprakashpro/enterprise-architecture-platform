import { buildField, humanize } from '@platform/shared';
import type { DataSource, ExecResult, Field, QueryRequest, QueryResult, Role } from '@platform/shared';
import type { RawColumn } from '@platform/shared';
import type { DataClient } from './types';

/**
 * Self-contained client used by the standalone demo and by the test suite. It
 * mirrors the backend's behavior closely enough to exercise every component
 * without a running server. Mutations are kept in memory.
 */
type Row = Record<string, unknown>;

function table(schema: string, name: string, cols: RawColumn[], pk: string[], caps: Partial<DataSource['capabilities']> = {}): DataSource {
  const fields = cols.map(buildField);
  const relations = cols
    .filter((c) => c.references)
    .map((c) => ({ kind: 'belongsTo' as const, localField: c.name, target: c.references!.source, targetField: c.references!.field }));
  return {
    id: `${schema}.${name}`,
    kind: 'table',
    schema,
    name,
    label: humanize(name),
    capabilities: { read: true, create: true, update: true, delete: true, execute: false, ...caps },
    primaryKey: pk,
    fields,
    relations,
  };
}

function col(name: string, dataType: string, extra: Partial<RawColumn> = {}): RawColumn {
  return { name, dataType, nullable: false, isPrimaryKey: false, isGenerated: false, ...extra };
}

export function buildFixtureCatalog(): DataSource[] {
  const categories = table('public', 'categories', [col('id', 'int4', { isPrimaryKey: true, isGenerated: true }), col('name', 'varchar', { maxLength: 100 })], ['id']);
  const products = table(
    'public',
    'products',
    [
      col('id', 'int4', { isPrimaryKey: true, isGenerated: true }),
      col('sku', 'varchar', { maxLength: 40 }),
      col('name', 'varchar', { maxLength: 200 }),
      col('category_id', 'int4', { references: { source: 'public.categories', field: 'id', displayField: 'name' } }),
      col('price', 'numeric'),
      col('stock', 'int4'),
      col('active', 'bool'),
    ],
    ['id'],
  );
  const customers = table(
    'public',
    'customers',
    [
      col('id', 'int4', { isPrimaryKey: true, isGenerated: true }),
      col('full_name', 'varchar', { maxLength: 150 }),
      col('email', 'varchar', { maxLength: 255 }),
      col('loyalty_points', 'int4'),
      col('tier', 'varchar', { maxLength: 10, enumValues: ['bronze', 'silver', 'gold'] }),
    ],
    ['id'],
  );
  const orders = table(
    'public',
    'orders',
    [
      col('id', 'int4', { isPrimaryKey: true, isGenerated: true }),
      col('customer_id', 'int4', { references: { source: 'public.customers', field: 'id', displayField: 'full_name' } }),
      col('status', 'varchar', { maxLength: 12, enumValues: ['pending', 'paid', 'shipped', 'cancelled'] }),
      col('total', 'numeric'),
    ],
    ['id'],
    { create: false, delete: false },
  );

  const lowStockResult: Field[] = products.fields;
  const procedure: DataSource = {
    id: 'public.recalc_customer_loyalty',
    kind: 'procedure',
    schema: 'public',
    name: 'recalc_customer_loyalty',
    label: 'Recalc Customer Loyalty',
    capabilities: { read: false, create: false, update: false, delete: false, execute: true },
    primaryKey: [],
    fields: [buildField(col('loyalty_points', 'int4'))],
    params: [{ name: 'customer_id', dbType: 'int4', uiType: 'number', required: true }],
    relations: [],
  };
  const lowStock: DataSource = {
    id: 'public.get_low_stock_products',
    kind: 'function',
    schema: 'public',
    name: 'get_low_stock_products',
    label: 'Get Low Stock Products',
    capabilities: { read: false, create: false, update: false, delete: false, execute: true },
    primaryKey: [],
    fields: lowStockResult,
    params: [{ name: 'threshold', dbType: 'int4', uiType: 'number', required: true }],
    relations: [],
  };

  return [categories, products, customers, orders, lowStock, procedure, ...buildEapSources()];
}

// --- Enterprise Architecture Platform (ea.*) fixtures ----------------------

function meta(): RawColumn[] {
  return [
    col('ID', 'bigint', { isPrimaryKey: true, isGenerated: true }),
    col('EARefID', 'varchar', { maxLength: 30 }),
    col('TenantID', 'bigint'),
    col('IsActive', 'char', { maxLength: 1, enumValues: ['Y', 'N'] }),
  ];
}

function buildEapSources(): DataSource[] {
  const capability = table('ea', 'BusinessCapability', [
    ...meta(),
    col('Name', 'varchar', { maxLength: 255 }),
    col('CapabilityLevel', 'int'),
    col('ParentCapabilityID', 'bigint', { nullable: true, references: { source: 'ea.BusinessCapability', field: 'ID', displayField: 'Name' } }),
  ], ['ID']);
  const strategic = table('ea', 'StrategicElement', [
    ...meta(),
    col('Name', 'varchar', { maxLength: 255 }),
    col('ElementType', 'varchar', { maxLength: 50, enumValues: ['VISION', 'GOAL', 'OBJECTIVE', 'KPI_TARGET'] }),
    col('ParentStrategicElementID', 'bigint', { nullable: true, references: { source: 'ea.StrategicElement', field: 'ID', displayField: 'Name' } }),
    col('TargetDate', 'date', { nullable: true }),
  ], ['ID']);
  const bridge = table('ea', 'EABridge', [
    col('BridgeID', 'bigint', { isPrimaryKey: true, isGenerated: true }),
    col('SourceType', 'varchar', { maxLength: 50 }),
    col('SourceReference', 'bigint'),
    col('BridgeType', 'varchar', { maxLength: 50, enumValues: ['REALIZES', 'MOTIVATES', 'OWNS'] }),
    col('TargetType', 'varchar', { maxLength: 50 }),
    col('TargetReference', 'bigint'),
  ], ['BridgeID']);
  const audit = table('ea', 'AuditHistory', [
    col('AuditID', 'bigint', { isPrimaryKey: true, isGenerated: true }),
    col('EntityType', 'varchar', { maxLength: 50 }),
    col('OperationType', 'varchar', { maxLength: 20, enumValues: ['INSERT', 'UPDATE', 'DELETE'] }),
    col('VersionNo', 'int'),
    col('ChangedBy', 'varchar', { maxLength: 100 }),
    col('ChangeTimestamp', 'datetime2'),
  ], ['AuditID'], { create: false, update: false, delete: false });

  const lineage: DataSource = {
    id: 'ea.get_capability_process_lineage',
    kind: 'function',
    schema: 'ea',
    name: 'get_capability_process_lineage',
    label: 'Capability → Process Lineage',
    capabilities: { read: false, create: false, update: false, delete: false, execute: true },
    primaryKey: [],
    fields: [buildField(col('Name', 'varchar', { maxLength: 255 })), buildField(col('ProcessVersion', 'varchar', { maxLength: 20 }))],
    params: [{ name: 'TenantID', dbType: 'bigint', uiType: 'number', required: true }],
    relations: [],
  };
  return [capability, strategic, bridge, audit, lineage];
}

export class InMemoryDataClient implements DataClient {
  private catalog = buildFixtureCatalog();
  private store: Record<string, Row[]> = {
    'public.categories': [
      { id: 1, name: 'Electronics' },
      { id: 2, name: 'Books' },
      { id: 3, name: 'Home & Kitchen' },
    ],
    'public.products': [
      { id: 1, sku: 'EL-001', name: 'Wireless Headphones', category_id: 1, price: 199.99, stock: 42, active: true },
      { id: 2, sku: 'EL-002', name: 'USB-C Charger 65W', category_id: 1, price: 39.99, stock: 8, active: true },
      { id: 3, sku: 'BK-001', name: 'The Pragmatic Programmer', category_id: 2, price: 44.5, stock: 120, active: true },
      { id: 4, sku: 'HK-001', name: 'Espresso Machine', category_id: 3, price: 349.0, stock: 3, active: true },
      { id: 5, sku: 'EL-003', name: 'Mechanical Keyboard', category_id: 1, price: 129.0, stock: 0, active: false },
    ],
    'public.customers': [
      { id: 1, full_name: 'Ada Lovelace', email: 'ada@example.com', loyalty_points: 0, tier: 'bronze' },
      { id: 2, full_name: 'Alan Turing', email: 'alan@example.com', loyalty_points: 0, tier: 'bronze' },
      { id: 3, full_name: 'Grace Hopper', email: 'grace@example.com', loyalty_points: 0, tier: 'bronze' },
    ],
    'public.orders': [
      { id: 1, customer_id: 1, status: 'paid', total: 239.98 },
      { id: 2, customer_id: 1, status: 'shipped', total: 44.5 },
      { id: 3, customer_id: 2, status: 'pending', total: 349.0 },
    ],
    'ea.BusinessCapability': [
      { ID: 1, EARefID: 'CAP-001', TenantID: 1, IsActive: 'Y', Name: 'Customer Management', CapabilityLevel: 1, ParentCapabilityID: null },
      { ID: 2, EARefID: 'CAP-002', TenantID: 1, IsActive: 'Y', Name: 'Billing Management', CapabilityLevel: 2, ParentCapabilityID: 1 },
      { ID: 3, EARefID: 'CAP-003', TenantID: 1, IsActive: 'Y', Name: 'Risk Management', CapabilityLevel: 1, ParentCapabilityID: null },
    ],
    'ea.StrategicElement': [
      { ID: 1, EARefID: 'SE-001', TenantID: 1, IsActive: 'Y', Name: 'Become market leader', ElementType: 'VISION', ParentStrategicElementID: null, TargetDate: null },
      { ID: 2, EARefID: 'SE-002', TenantID: 1, IsActive: 'Y', Name: 'Grow revenue 20%', ElementType: 'GOAL', ParentStrategicElementID: 1, TargetDate: null },
      { ID: 3, EARefID: 'SE-003', TenantID: 1, IsActive: 'Y', Name: 'Launch new product line', ElementType: 'OBJECTIVE', ParentStrategicElementID: 2, TargetDate: '2026-12-31' },
      { ID: 4, EARefID: 'SE-004', TenantID: 1, IsActive: 'Y', Name: 'NPS >= 50', ElementType: 'KPI_TARGET', ParentStrategicElementID: 2, TargetDate: null },
    ],
    'ea.EABridge': [
      { BridgeID: 1, SourceType: 'BusinessCapability', SourceReference: 2, BridgeType: 'REALIZES', TargetType: 'BusinessProcess', TargetReference: 1 },
      { BridgeID: 2, SourceType: 'BusinessCapability', SourceReference: 3, BridgeType: 'REALIZES', TargetType: 'BusinessProcess', TargetReference: 3 },
      { BridgeID: 3, SourceType: 'StrategicElement', SourceReference: 2, BridgeType: 'MOTIVATES', TargetType: 'BusinessCapability', TargetReference: 1 },
      { BridgeID: 4, SourceType: 'OrganizationUnit', SourceReference: 1, BridgeType: 'OWNS', TargetType: 'BusinessCapability', TargetReference: 3 },
    ],
    'ea.AuditHistory': [
      { AuditID: 1, EntityType: 'BusinessCapability', OperationType: 'INSERT', VersionNo: 1, ChangedBy: 'architect', ChangeTimestamp: '2026-06-16T00:00:00.000Z' },
    ],
    'ea.BusinessProcess': [
      { ID: 1, Name: 'Supplier Invoice Processing', ProcessVersion: '1.0' },
      { ID: 2, Name: 'Customer Onboarding', ProcessVersion: '2.1' },
      { ID: 3, Name: 'Credit Risk Assessment', ProcessVersion: '1.3' },
    ],
  };
  private seq: Record<string, number> = { 'public.products': 5, 'public.customers': 3, 'public.orders': 3, 'public.categories': 3, 'ea.BusinessCapability': 3, 'ea.StrategicElement': 4, 'ea.EABridge': 4, 'ea.AuditHistory': 1 };

  constructor(public readonly role: Role = 'editor') {}

  private source(id: string): DataSource {
    const s = this.catalog.find((c) => c.id === id);
    if (!s) throw new Error(`Unknown source ${id}`);
    return s;
  }

  async getCatalog() {
    return this.catalog;
  }

  async query(sourceId: string, req: QueryRequest): Promise<QueryResult> {
    const source = this.source(sourceId);
    let rows = [...(this.store[sourceId] ?? [])];
    for (const f of req.filters ?? []) {
      if (!source.fields.some((x) => x.name === f.field)) throw new Error(`Unknown field ${f.field}`);
      rows = rows.filter((r) => {
        const v = r[f.field];
        switch (f.op) {
          case 'eq': return v === f.value;
          case 'like': return String(v ?? '').toLowerCase().includes(String(f.value ?? '').toLowerCase());
          case 'gte': return (v as number) >= (f.value as number);
          case 'lte': return (v as number) <= (f.value as number);
          default: return true;
        }
      });
    }
    if (req.sort) {
      const dir = req.sort.dir === 'desc' ? -1 : 1;
      rows.sort((a, b) => (a[req.sort!.field]! > b[req.sort!.field]! ? dir : -dir));
    }
    const total = rows.length;
    const page = req.page ?? 1;
    const pageSize = req.pageSize ?? 25;
    rows = rows.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize);
    return { rows, total, page, pageSize };
  }

  async findByPk(sourceId: string, pk: string | number) {
    const pkf = this.source(sourceId).primaryKey[0];
    const row = (this.store[sourceId] ?? []).find((r) => String(r[pkf]) === String(pk));
    if (!row) throw new Error('Not found');
    return row;
  }

  async create(sourceId: string, payload: Row) {
    const source = this.source(sourceId);
    if (!source.capabilities.create) throw new Error('create not allowed');
    const pkf = source.primaryKey[0];
    const id = (this.seq[sourceId] = (this.seq[sourceId] ?? 0) + 1);
    const row = { ...payload, [pkf]: id };
    (this.store[sourceId] ??= []).push(row);
    return row;
  }

  async update(sourceId: string, pk: string | number, payload: Row) {
    const row = await this.findByPk(sourceId, pk);
    Object.assign(row, payload);
    return row;
  }

  async remove(sourceId: string, pk: string | number) {
    const source = this.source(sourceId);
    if (!source.capabilities.delete) throw new Error('delete not allowed');
    const pkf = source.primaryKey[0];
    this.store[sourceId] = (this.store[sourceId] ?? []).filter((r) => String(r[pkf]) !== String(pk));
    return { deleted: true as const, id: pk };
  }

  async exec(sourceId: string, args: Row): Promise<ExecResult> {
    const source = this.source(sourceId);
    for (const p of source.params ?? []) {
      if (p.required && args[p.name] == null) throw new Error(`Missing param ${p.name}`);
    }
    if (sourceId === 'public.get_low_stock_products') {
      const rows = this.store['public.products'].filter((p) => (p.stock as number) <= Number(args.threshold));
      return { rows, rowCount: rows.length };
    }
    if (sourceId === 'ea.get_capability_process_lineage') {
      const ids = new Set(
        (this.store['ea.EABridge'] ?? [])
          .filter((b) => b.SourceType === 'BusinessCapability' && b.TargetType === 'BusinessProcess' && b.BridgeType === 'REALIZES')
          .map((b) => b.TargetReference),
      );
      const rows = (this.store['ea.BusinessProcess'] ?? []).filter((p) => ids.has(p.ID));
      return { rows, rowCount: rows.length };
    }
    if (sourceId === 'public.recalc_customer_loyalty') {
      const cid = Number(args.customer_id);
      const spend = this.store['public.orders']
        .filter((o) => o.customer_id === cid && (o.status === 'paid' || o.status === 'shipped'))
        .reduce((s, o) => s + Number(o.total), 0);
      const points = Math.floor(spend / 10);
      const cust = this.store['public.customers'].find((c) => c.id === cid);
      if (cust) cust.loyalty_points = points;
      return { rows: [{ customer_id: cid, loyalty_points: points }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }
}
