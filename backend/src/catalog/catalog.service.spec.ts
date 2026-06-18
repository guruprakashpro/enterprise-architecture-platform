import { NotFoundException } from '@nestjs/common';
import { IntrospectionService } from '../introspection/introspection.service';
import { MockPostgresProvider } from '../introspection/mock-postgres.provider';
import { ArchitectureRepositoryService } from '../repository/architecture-repository.service';
import { InMemoryRepositoryStore } from '../repository/in-memory.store';
import { CatalogService } from './catalog.service';

describe('CatalogService (override layer)', () => {
  let catalog: CatalogService;

  beforeEach(() => {
    const repo = new ArchitectureRepositoryService(new InMemoryRepositoryStore());
    catalog = new CatalogService(new IntrospectionService(new MockPostgresProvider()), repo);
  });

  it('applies seeded label + capability overrides', () => {
    const orders = catalog.get('public.orders');
    expect(orders.label).toBe('Sales Orders');
    expect(orders.capabilities.create).toBe(false);
    expect(orders.capabilities.delete).toBe(false);
    // read/update untouched
    expect(orders.capabilities.read).toBe(true);
    expect(orders.capabilities.update).toBe(true);
  });

  it('applies a field-level label override', () => {
    const customers = catalog.get('public.customers');
    expect(customers.fields.find((f) => f.name === 'full_name')!.label).toBe('Customer Name');
  });

  it('lets a new override hide fields and survive a refresh', () => {
    catalog.setOverride('public.products', { hiddenFields: ['description'] });
    const products = catalog.get('public.products');
    expect(products.fields.some((f) => f.name === 'description')).toBe(false);

    catalog.refresh(); // simulate re-introspection
    expect(catalog.get('public.products').fields.some((f) => f.name === 'description')).toBe(false);
  });

  it('hides unexposed sources from the runtime catalog', () => {
    catalog.setOverride('public.order_items', { exposed: false });
    expect(catalog.list().some((s) => s.id === 'public.order_items')).toBe(false);
    expect(() => catalog.get('public.order_items')).toThrow(NotFoundException);
    // ...but still visible in the admin/all view
    expect(catalog.listAll(true).some((s) => s.id === 'public.order_items')).toBe(true);
  });

  it('changes a field uiType/component via override', () => {
    catalog.setOverride('public.products', { fields: { stock: { uiType: 'number', defaultComponent: 'number', label: 'Units In Stock' } } });
    const stock = catalog.get('public.products').fields.find((f) => f.name === 'stock')!;
    expect(stock.label).toBe('Units In Stock');
  });
});
