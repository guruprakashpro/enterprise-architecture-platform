import { IntrospectionService } from './introspection.service';
import { MockPostgresProvider } from './mock-postgres.provider';

describe('IntrospectionService', () => {
  let service: IntrospectionService;

  beforeEach(() => {
    service = new IntrospectionService(new MockPostgresProvider());
  });

  it('introspects every table and routine as a data source', () => {
    const sources = service.introspect();
    const ids = sources.map((s) => s.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'public.categories',
        'public.products',
        'public.customers',
        'public.orders',
        'public.order_items',
        'public.get_customer_orders',
        'public.get_low_stock_products',
        'public.recalc_customer_loyalty',
      ]),
    );
  });

  it('humanizes labels and resolves primary keys', () => {
    const orderItems = service.introspect().find((s) => s.id === 'public.order_items')!;
    expect(orderItems.label).toBe('Order Items');
    expect(orderItems.primaryKey).toEqual(['id']);
  });

  describe('type mapping', () => {
    const fields = () => service.introspect().find((s) => s.id === 'public.products')!.fields;

    it('detects money columns by name + numeric type', () => {
      expect(fields().find((f) => f.name === 'price')!.uiType).toBe('money');
      expect(fields().find((f) => f.name === 'price')!.defaultComponent).toBe('currency');
    });

    it('maps numeric non-money to number', () => {
      expect(fields().find((f) => f.name === 'stock')!.uiType).toBe('number');
    });

    it('maps timestamptz to datetime and bool to boolean', () => {
      expect(fields().find((f) => f.name === 'created_at')!.uiType).toBe('datetime');
      expect(fields().find((f) => f.name === 'active')!.uiType).toBe('boolean');
    });

    it('maps text columns to longtext and varchar to text', () => {
      expect(fields().find((f) => f.name === 'description')!.uiType).toBe('longtext');
      expect(fields().find((f) => f.name === 'sku')!.uiType).toBe('text');
    });

    it('detects foreign keys as fk-ref with a lookup component', () => {
      const fk = fields().find((f) => f.name === 'category_id')!;
      expect(fk.uiType).toBe('fk-ref');
      expect(fk.defaultComponent).toBe('lookup');
      expect(fk.references).toEqual({ source: 'public.categories', field: 'id', displayField: 'name' });
    });

    it('detects enum columns', () => {
      const customers = service.introspect().find((s) => s.id === 'public.customers')!;
      const tier = customers.fields.find((f) => f.name === 'tier')!;
      expect(tier.uiType).toBe('enum');
      expect(tier.enumValues).toEqual(['bronze', 'silver', 'gold']);
    });
  });

  describe('relations', () => {
    it('derives belongsTo from FK columns', () => {
      const products = service.introspect().find((s) => s.id === 'public.products')!;
      expect(products.relations).toContainEqual({
        kind: 'belongsTo',
        localField: 'category_id',
        target: 'public.categories',
        targetField: 'id',
      });
    });

    it('derives hasMany on the referenced table', () => {
      const categories = service.introspect().find((s) => s.id === 'public.categories')!;
      expect(categories.relations).toContainEqual({
        kind: 'hasMany',
        localField: 'id',
        target: 'public.products',
        targetField: 'category_id',
      });
    });
  });

  describe('capabilities', () => {
    it('marks tables as full CRUD and routines as execute-only', () => {
      const sources = service.introspect();
      const products = sources.find((s) => s.id === 'public.products')!;
      expect(products.capabilities).toEqual({ read: true, create: true, update: true, delete: true, execute: false });

      const proc = sources.find((s) => s.id === 'public.recalc_customer_loyalty')!;
      expect(proc.capabilities.execute).toBe(true);
      expect(proc.capabilities.read).toBe(false);
      expect(proc.params).toEqual([
        { name: 'customer_id', dbType: 'int4', uiType: 'number', required: true, enumValues: undefined },
      ]);
    });
  });
});
