import { BadRequestException } from '@nestjs/common';
import type { DataSource } from '@platform/shared';
import { IntrospectionService } from '../introspection/introspection.service';
import { MockPostgresProvider } from '../introspection/mock-postgres.provider';
import { runQuery, validateWrite } from './query-builder';

describe('query-builder', () => {
  let db: MockPostgresProvider;
  let products: DataSource;

  beforeEach(() => {
    db = new MockPostgresProvider();
    products = new IntrospectionService(db).introspect().find((s) => s.id === 'public.products')!;
  });

  const rows = () => db.rows('public.products');

  describe('runQuery — filtering', () => {
    it('filters with eq', () => {
      const r = runQuery(products, rows(), { filters: [{ field: 'active', op: 'eq', value: true }] });
      expect(r.total).toBe(4);
      expect(r.rows.every((p) => p.active === true)).toBe(true);
    });

    it('filters with like (case-insensitive substring)', () => {
      const r = runQuery(products, rows(), { filters: [{ field: 'name', op: 'like', value: 'key' }] });
      expect(r.rows.map((p) => p.sku)).toEqual(['EL-003']);
    });

    it('filters with gte and in', () => {
      expect(runQuery(products, rows(), { filters: [{ field: 'price', op: 'gte', value: 100 }] }).total).toBe(3);
      expect(runQuery(products, rows(), { filters: [{ field: 'category_id', op: 'in', value: [2, 3] }] }).total).toBe(2);
    });

    it('filters with is_null on a nullable column', () => {
      const r = runQuery(products, rows(), { filters: [{ field: 'description', op: 'is_null' }] });
      expect(r.rows.map((p) => p.sku)).toEqual(['BK-001']);
    });

    it('rejects an unknown filter field (allow-list)', () => {
      expect(() => runQuery(products, rows(), { filters: [{ field: 'evil; DROP TABLE', op: 'eq', value: 1 }] })).toThrow(BadRequestException);
    });
  });

  describe('runQuery — sort + pagination', () => {
    it('sorts ascending and descending', () => {
      const asc = runQuery(products, rows(), { sort: { field: 'price', dir: 'asc' } });
      expect(asc.rows[0].sku).toBe('EL-002');
      const desc = runQuery(products, rows(), { sort: { field: 'price', dir: 'desc' } });
      expect(desc.rows[0].sku).toBe('HK-001');
    });

    it('paginates and reports total', () => {
      const page1 = runQuery(products, rows(), { page: 1, pageSize: 2, sort: { field: 'id', dir: 'asc' } });
      expect(page1.rows).toHaveLength(2);
      expect(page1.total).toBe(5);
      const page3 = runQuery(products, rows(), { page: 3, pageSize: 2, sort: { field: 'id', dir: 'asc' } });
      expect(page3.rows).toHaveLength(1);
    });

    it('rejects an unknown sort field', () => {
      expect(() => runQuery(products, rows(), { sort: { field: 'nope', dir: 'asc' } })).toThrow(BadRequestException);
    });
  });

  describe('validateWrite', () => {
    it('strips generated + pk fields and keeps writable ones on create', () => {
      const clean = validateWrite(products, { sku: 'NEW-1', name: 'New', category_id: 1, price: 9.99, stock: 5, active: true, id: 999, created_at: 'x' }, 'create');
      expect(clean).not.toHaveProperty('id');
      expect(clean).not.toHaveProperty('created_at');
      expect(clean.price).toBe(9.99);
    });

    it('requires non-nullable fields on create', () => {
      expect(() => validateWrite(products, { name: 'no sku' }, 'create')).toThrow(/required/i);
    });

    it('enforces enum membership', () => {
      const customers = new IntrospectionService(db).introspect().find((s) => s.id === 'public.customers')!;
      expect(() => validateWrite(customers, { full_name: 'X', email: 'x@y.z', loyalty_points: 0, tier: 'platinum' }, 'create')).toThrow(/one of/i);
    });

    it('enforces max length', () => {
      expect(() => validateWrite(products, { sku: 'x'.repeat(41), name: 'n', category_id: 1, price: 1, stock: 1, active: true }, 'create')).toThrow(/max length/i);
    });

    it('rejects unknown keys in the payload', () => {
      expect(() => validateWrite(products, { name: 'n', injected: 1 }, 'update')).toThrow(/Unknown field/);
    });

    it('allows partial payloads on update', () => {
      const clean = validateWrite(products, { stock: 10 }, 'update');
      expect(clean).toEqual({ stock: 10 });
    });
  });
});
