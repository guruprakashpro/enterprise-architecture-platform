import { describe, expect, it } from 'vitest';
import { InMemoryDataClient, buildFixtureCatalog } from './memory-client';

describe('InMemoryDataClient', () => {
  it('exposes a catalog mirroring the backend type-mapping', async () => {
    const catalog = buildFixtureCatalog();
    const products = catalog.find((s) => s.id === 'public.products')!;
    expect(products.fields.find((f) => f.name === 'price')!.uiType).toBe('money');
    expect(products.fields.find((f) => f.name === 'category_id')!.uiType).toBe('fk-ref');
  });

  it('filters and paginates', async () => {
    const c = new InMemoryDataClient();
    const active = await c.query('public.products', { filters: [{ field: 'active', op: 'eq', value: true }] });
    expect(active.total).toBe(4);
    const page = await c.query('public.products', { pageSize: 2, page: 1 });
    expect(page.rows).toHaveLength(2);
    expect(page.total).toBe(5);
  });

  it('honors capability flags from metadata (orders not creatable)', async () => {
    const c = new InMemoryDataClient();
    await expect(c.create('public.orders', { customer_id: 1, status: 'pending', total: 1 })).rejects.toThrow();
  });

  it('creates and updates products', async () => {
    const c = new InMemoryDataClient();
    const created = await c.create('public.products', { sku: 'X-1', name: 'X', category_id: 1, price: 1, stock: 1, active: true });
    expect(created.id).toBe(6);
    const updated = await c.update('public.products', 6, { stock: 50 });
    expect(updated.stock).toBe(50);
  });

  it('runs procedures and functions', async () => {
    const c = new InMemoryDataClient();
    const low = await c.exec('public.get_low_stock_products', { threshold: 10 });
    expect(low.rowCount).toBe(3);
    const loyalty = await c.exec('public.recalc_customer_loyalty', { customer_id: 1 });
    expect(loyalty.rows[0].loyalty_points).toBe(28);
    await expect(c.exec('public.recalc_customer_loyalty', {})).rejects.toThrow();
  });
});
