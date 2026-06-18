import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { CatalogService } from '../catalog/catalog.service';
import { IntrospectionService } from '../introspection/introspection.service';
import { MockPostgresProvider } from '../introspection/mock-postgres.provider';
import { ArchitectureRepositoryService } from '../repository/architecture-repository.service';
import { InMemoryRepositoryStore } from '../repository/in-memory.store';
import { DataGatewayService } from './data-gateway.service';

describe('DataGatewayService', () => {
  let db: MockPostgresProvider;
  let catalog: CatalogService;
  let gateway: DataGatewayService;
  let repo: ArchitectureRepositoryService;

  beforeEach(() => {
    db = new MockPostgresProvider();
    repo = new ArchitectureRepositoryService(new InMemoryRepositoryStore());
    catalog = new CatalogService(new IntrospectionService(db), repo);
    gateway = new DataGatewayService(catalog, db, repo);
  });

  describe('read', () => {
    it('queries with pagination metadata', () => {
      const res = gateway.query('public.products', { pageSize: 2 });
      expect(res.total).toBe(5);
      expect(res.rows).toHaveLength(2);
      expect(res.pageSize).toBe(2);
    });

    it('finds a single row by pk', () => {
      expect(gateway.findByPk('public.customers', 1).full_name).toBe('Ada Lovelace');
    });

    it('throws NotFound for a missing pk', () => {
      expect(() => gateway.findByPk('public.customers', 999)).toThrow(NotFoundException);
    });

    it('throws NotFound for an unexposed source', () => {
      catalog.setOverride('public.products', { exposed: false });
      expect(() => gateway.query('public.products', {})).toThrow(NotFoundException);
    });
  });

  describe('create / update / delete', () => {
    it('creates a product, assigning id and generated timestamp', () => {
      const created = gateway.create('public.products', { sku: 'EL-099', name: 'New Gadget', category_id: 1, price: 12.5, stock: 7, active: true });
      expect(created.id).toBe(6);
      expect(typeof created.created_at).toBe('string');
      expect(gateway.query('public.products', {}).total).toBe(6);
    });

    it('updates a row in place', () => {
      const updated = gateway.update('public.products', 2, { stock: 100 });
      expect(updated.stock).toBe(100);
      expect(gateway.findByPk('public.products', 2).stock).toBe(100);
    });

    it('deletes a row', () => {
      gateway.remove('public.products', 5);
      expect(gateway.query('public.products', {}).total).toBe(4);
      expect(() => gateway.findByPk('public.products', 5)).toThrow(NotFoundException);
    });

    it('honors capability overrides — orders cannot be created/deleted', () => {
      expect(() => gateway.create('public.orders', { customer_id: 1, status: 'pending', total: 10 })).toThrow(ForbiddenException);
      expect(() => gateway.remove('public.orders', 1)).toThrow(ForbiddenException);
      // ...but updates are still allowed
      expect(gateway.update('public.orders', 3, { status: 'paid' }).status).toBe('paid');
    });
  });

  describe('exec — stored procedures / functions', () => {
    it('runs get_customer_orders', () => {
      const res = gateway.exec('public.get_customer_orders', { customer_id: 1 });
      expect(res.rowCount).toBe(2);
      expect(res.rows.every((o) => o.customer_id === 1)).toBe(true);
    });

    it('runs get_low_stock_products', () => {
      const res = gateway.exec('public.get_low_stock_products', { threshold: 10 });
      expect(res.rows.map((p) => p.sku).sort()).toEqual(['EL-002', 'EL-003', 'HK-001']);
    });

    it('runs recalc_customer_loyalty and mutates the customer', () => {
      const res = gateway.exec('public.recalc_customer_loyalty', { customer_id: 1 });
      // Ada has a paid order (239.98) + shipped order (44.5) = 284.48 -> 28 points
      expect(res.rows[0]).toEqual({ customer_id: 1, loyalty_points: 28 });
      expect(gateway.findByPk('public.customers', 1).loyalty_points).toBe(28);
      expect(gateway.findByPk('public.customers', 1).tier).toBe('bronze');
    });

    it('rejects a missing required parameter', () => {
      expect(() => gateway.exec('public.recalc_customer_loyalty', {})).toThrow(BadRequestException);
    });

    it('refuses to execute a non-executable source', () => {
      expect(() => gateway.exec('public.products', {})).toThrow(ForbiddenException);
    });
  });

  describe('audit trail', () => {
    it('records create/update/delete/exec with the acting role', () => {
      gateway.create('public.products', { sku: 'A-1', name: 'A', category_id: 1, price: 1, stock: 1, active: true }, 'editor');
      gateway.update('public.products', 1, { stock: 9 }, 'editor');
      gateway.remove('public.products', 2, 'admin');
      gateway.exec('public.get_low_stock_products', { threshold: 5 }, 'viewer');

      const actions = repo.listAudit().map((e) => e.action);
      expect(actions).toEqual(expect.arrayContaining(['data.create', 'data.update', 'data.delete', 'exec']));
      expect(repo.listAudit({ action: 'data.delete' })[0].actor).toBe('admin');
    });
  });
});
