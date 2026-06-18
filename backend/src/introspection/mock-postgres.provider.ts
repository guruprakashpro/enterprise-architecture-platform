import { Injectable } from '@nestjs/common';
import { eapExec, eapRoutines, eapSeed, eapTables } from './eap-schema';
import type { RawRoutine, RawTable, Row } from './provider-types';

// Re-export so existing importers keep working.
export type { RawRoutine, RawTable, Row } from './provider-types';

/**
 * Stand-in for a real database connection. In production this provider would run
 * `information_schema` / `pg_catalog` (or SQL Server catalog views) and execute
 * parameterized SQL. Here it holds an in-memory schema + seed data so the whole
 * platform runs and is testable without an external database.
 *
 * It exposes two schemas:
 *   - `public.*` — an e-commerce demo dataset.
 *   - `ea.*`     — the Enterprise Architecture Platform (Business Architecture
 *                  Subsystem) schema, implemented in `eap-schema.ts`.
 *
 * The shape it exposes (raw columns, keys, foreign keys, routine params) is what a
 * real introspection query returns, so swapping in a real `pg`/`mssql` driver only
 * touches this one file.
 */

@Injectable()
export class MockPostgresProvider {
  /** The live data store, keyed by "schema.name". Mutated by the Data Gateway. */
  private store = new Map<string, Row[]>();
  private sequences = new Map<string, number>();

  constructor() {
    this.seed();
  }

  // ---- Introspection surface -------------------------------------------------

  getTables(): RawTable[] {
    const fk = (source: string, field: string, displayField: string) => ({ source, field, displayField });
    return [
      {
        schema: 'public',
        name: 'categories',
        kind: 'table',
        description: 'Product categories.',
        primaryKey: ['id'],
        columns: [
          { name: 'id', dataType: 'int4', nullable: false, isPrimaryKey: true, isGenerated: true },
          { name: 'name', dataType: 'varchar', nullable: false, isPrimaryKey: false, isGenerated: false, maxLength: 100 },
          { name: 'slug', dataType: 'varchar', nullable: false, isPrimaryKey: false, isGenerated: false, maxLength: 120 },
        ],
      },
      {
        schema: 'public',
        name: 'products',
        kind: 'table',
        description: 'Sellable products.',
        primaryKey: ['id'],
        columns: [
          { name: 'id', dataType: 'int4', nullable: false, isPrimaryKey: true, isGenerated: true },
          { name: 'sku', dataType: 'varchar', nullable: false, isPrimaryKey: false, isGenerated: false, maxLength: 40 },
          { name: 'name', dataType: 'varchar', nullable: false, isPrimaryKey: false, isGenerated: false, maxLength: 200 },
          { name: 'description', dataType: 'text', nullable: true, isPrimaryKey: false, isGenerated: false },
          { name: 'category_id', dataType: 'int4', nullable: false, isPrimaryKey: false, isGenerated: false, references: fk('public.categories', 'id', 'name') },
          { name: 'price', dataType: 'numeric', nullable: false, isPrimaryKey: false, isGenerated: false },
          { name: 'stock', dataType: 'int4', nullable: false, isPrimaryKey: false, isGenerated: false },
          { name: 'active', dataType: 'bool', nullable: false, isPrimaryKey: false, isGenerated: false },
          { name: 'created_at', dataType: 'timestamptz', nullable: false, isPrimaryKey: false, isGenerated: true },
        ],
      },
      {
        schema: 'public',
        name: 'customers',
        kind: 'table',
        description: 'Registered customers.',
        primaryKey: ['id'],
        columns: [
          { name: 'id', dataType: 'int4', nullable: false, isPrimaryKey: true, isGenerated: true },
          { name: 'full_name', dataType: 'varchar', nullable: false, isPrimaryKey: false, isGenerated: false, maxLength: 150 },
          { name: 'email', dataType: 'varchar', nullable: false, isPrimaryKey: false, isGenerated: false, maxLength: 255 },
          { name: 'loyalty_points', dataType: 'int4', nullable: false, isPrimaryKey: false, isGenerated: false },
          { name: 'tier', dataType: 'varchar', nullable: false, isPrimaryKey: false, isGenerated: false, maxLength: 10, enumValues: ['bronze', 'silver', 'gold'] },
          { name: 'created_at', dataType: 'timestamptz', nullable: false, isPrimaryKey: false, isGenerated: true },
        ],
      },
      {
        schema: 'public',
        name: 'orders',
        kind: 'table',
        description: 'Customer orders.',
        primaryKey: ['id'],
        columns: [
          { name: 'id', dataType: 'int4', nullable: false, isPrimaryKey: true, isGenerated: true },
          { name: 'customer_id', dataType: 'int4', nullable: false, isPrimaryKey: false, isGenerated: false, references: fk('public.customers', 'id', 'full_name') },
          { name: 'status', dataType: 'varchar', nullable: false, isPrimaryKey: false, isGenerated: false, maxLength: 12, enumValues: ['pending', 'paid', 'shipped', 'cancelled'] },
          { name: 'total', dataType: 'numeric', nullable: false, isPrimaryKey: false, isGenerated: false },
          { name: 'created_at', dataType: 'timestamptz', nullable: false, isPrimaryKey: false, isGenerated: true },
        ],
      },
      {
        schema: 'public',
        name: 'order_items',
        kind: 'table',
        description: 'Line items within an order.',
        primaryKey: ['id'],
        columns: [
          { name: 'id', dataType: 'int4', nullable: false, isPrimaryKey: true, isGenerated: true },
          { name: 'order_id', dataType: 'int4', nullable: false, isPrimaryKey: false, isGenerated: false, references: fk('public.orders', 'id', 'id') },
          { name: 'product_id', dataType: 'int4', nullable: false, isPrimaryKey: false, isGenerated: false, references: fk('public.products', 'id', 'name') },
          { name: 'quantity', dataType: 'int4', nullable: false, isPrimaryKey: false, isGenerated: false },
          { name: 'unit_price', dataType: 'numeric', nullable: false, isPrimaryKey: false, isGenerated: false },
        ],
      },
      // Enterprise Architecture Platform schema (ea.*) — see eap-schema.ts.
      ...eapTables(),
    ];
  }

  getRoutines(): RawRoutine[] {
    const productCols = this.getTables().find((t) => t.name === 'products')!.columns;
    const orderCols = this.getTables().find((t) => t.name === 'orders')!.columns;
    return [
      {
        schema: 'public',
        name: 'get_customer_orders',
        kind: 'function',
        description: 'Returns all orders for a given customer.',
        params: [{ name: 'customer_id', dataType: 'int4', required: true }],
        resultColumns: orderCols,
      },
      {
        schema: 'public',
        name: 'get_low_stock_products',
        kind: 'function',
        description: 'Returns products at or below the given stock threshold.',
        params: [{ name: 'threshold', dataType: 'int4', required: true }],
        resultColumns: productCols,
      },
      {
        schema: 'public',
        name: 'recalc_customer_loyalty',
        kind: 'procedure',
        description: 'Recomputes loyalty points (1 point per $10 of paid/shipped orders).',
        params: [{ name: 'customer_id', dataType: 'int4', required: true }],
        resultColumns: [
          { name: 'customer_id', dataType: 'int4', nullable: false, isPrimaryKey: false, isGenerated: false },
          { name: 'loyalty_points', dataType: 'int4', nullable: false, isPrimaryKey: false, isGenerated: false },
        ],
      },
      // Enterprise Architecture Platform routines (ea.*) — see eap-schema.ts.
      ...eapRoutines(),
    ];
  }

  // ---- Data surface (used by the Data Gateway) ------------------------------

  rows(sourceId: string): Row[] {
    const data = this.store.get(sourceId);
    if (!data) throw new Error(`Unknown data source: ${sourceId}`);
    return data;
  }

  nextId(sourceId: string): number {
    const next = (this.sequences.get(sourceId) ?? 0) + 1;
    this.sequences.set(sourceId, next);
    return next;
  }

  /** Execute a "stored procedure / function" by name with positional/named args. */
  execRoutine(name: string, args: Record<string, unknown>): Row[] {
    // EAP routines (ea.*) are handled in eap-schema.ts.
    const ea = eapExec(name, args, (id) => this.rows(id));
    if (ea !== null) return ea;
    switch (name) {
      case 'get_customer_orders': {
        const customerId = Number(args.customer_id);
        return this.rows('public.orders').filter((o) => o.customer_id === customerId);
      }
      case 'get_low_stock_products': {
        const threshold = Number(args.threshold);
        return this.rows('public.products').filter((p) => (p.stock as number) <= threshold);
      }
      case 'recalc_customer_loyalty': {
        const customerId = Number(args.customer_id);
        const eligible = this.rows('public.orders').filter(
          (o) => o.customer_id === customerId && (o.status === 'paid' || o.status === 'shipped'),
        );
        const spend = eligible.reduce((sum, o) => sum + Number(o.total), 0);
        const points = Math.floor(spend / 10);
        const customer = this.rows('public.customers').find((c) => c.id === customerId);
        if (!customer) throw new Error(`No customer with id ${customerId}`);
        customer.loyalty_points = points;
        customer.tier = points >= 100 ? 'gold' : points >= 30 ? 'silver' : 'bronze';
        return [{ customer_id: customerId, loyalty_points: points }];
      }
      default:
        throw new Error(`Unknown routine: ${name}`);
    }
  }

  /** Reset to pristine seed data — used between tests. */
  reset(): void {
    this.store.clear();
    this.sequences.clear();
    this.seed();
  }

  private seed(): void {
    const ts = (d: string) => new Date(d).toISOString();

    this.store.set('public.categories', [
      { id: 1, name: 'Electronics', slug: 'electronics' },
      { id: 2, name: 'Books', slug: 'books' },
      { id: 3, name: 'Home & Kitchen', slug: 'home-kitchen' },
    ]);
    this.sequences.set('public.categories', 3);

    this.store.set('public.products', [
      { id: 1, sku: 'EL-001', name: 'Wireless Headphones', description: 'Over-ear, noise cancelling.', category_id: 1, price: 199.99, stock: 42, active: true, created_at: ts('2026-01-10') },
      { id: 2, sku: 'EL-002', name: 'USB-C Charger 65W', description: 'GaN fast charger.', category_id: 1, price: 39.99, stock: 8, active: true, created_at: ts('2026-01-12') },
      { id: 3, sku: 'BK-001', name: 'The Pragmatic Programmer', description: null, category_id: 2, price: 44.5, stock: 120, active: true, created_at: ts('2026-02-01') },
      { id: 4, sku: 'HK-001', name: 'Espresso Machine', description: 'Semi-automatic, 15 bar.', category_id: 3, price: 349.0, stock: 3, active: true, created_at: ts('2026-02-15') },
      { id: 5, sku: 'EL-003', name: 'Mechanical Keyboard', description: 'Hot-swappable switches.', category_id: 1, price: 129.0, stock: 0, active: false, created_at: ts('2026-03-02') },
    ]);
    this.sequences.set('public.products', 5);

    this.store.set('public.customers', [
      { id: 1, full_name: 'Ada Lovelace', email: 'ada@example.com', loyalty_points: 0, tier: 'bronze', created_at: ts('2026-01-05') },
      { id: 2, full_name: 'Alan Turing', email: 'alan@example.com', loyalty_points: 0, tier: 'bronze', created_at: ts('2026-01-06') },
      { id: 3, full_name: 'Grace Hopper', email: 'grace@example.com', loyalty_points: 0, tier: 'bronze', created_at: ts('2026-01-07') },
    ]);
    this.sequences.set('public.customers', 3);

    this.store.set('public.orders', [
      { id: 1, customer_id: 1, status: 'paid', total: 239.98, created_at: ts('2026-03-10') },
      { id: 2, customer_id: 1, status: 'shipped', total: 44.5, created_at: ts('2026-03-12') },
      { id: 3, customer_id: 2, status: 'pending', total: 349.0, created_at: ts('2026-03-15') },
      { id: 4, customer_id: 3, status: 'cancelled', total: 129.0, created_at: ts('2026-03-16') },
    ]);
    this.sequences.set('public.orders', 4);

    this.store.set('public.order_items', [
      { id: 1, order_id: 1, product_id: 1, quantity: 1, unit_price: 199.99 },
      { id: 2, order_id: 1, product_id: 2, quantity: 1, unit_price: 39.99 },
      { id: 3, order_id: 2, product_id: 3, quantity: 1, unit_price: 44.5 },
      { id: 4, order_id: 3, product_id: 4, quantity: 1, unit_price: 349.0 },
      { id: 5, order_id: 4, product_id: 5, quantity: 1, unit_price: 129.0 },
    ]);
    this.sequences.set('public.order_items', 5);

    // ---- Enterprise Architecture Platform data (ea.*) ----
    const eap = eapSeed();
    for (const [id, rows] of Object.entries(eap.data)) this.store.set(id, rows);
    for (const [id, seq] of Object.entries(eap.sequences)) this.sequences.set(id, seq);
  }
}
