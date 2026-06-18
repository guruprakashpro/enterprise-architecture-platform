import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Platform API (e2e)', () => {
  let app: INestApplication;
  let server: any;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    server = app.getHttpServer();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health -> ok', async () => {
    const res = await request(server).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /api/catalog -> exposes tables and procedures', async () => {
    const res = await request(server).get('/api/catalog');
    expect(res.status).toBe(200);
    const ids = res.body.map((s: any) => s.id);
    expect(ids).toContain('public.products');
    expect(ids).toContain('public.recalc_customer_loyalty');
  });

  it('POST /api/data/:id/query -> reads with filter + pagination', async () => {
    const res = await request(server)
      .post('/api/data/public.products/query')
      .set('x-role', 'viewer')
      .send({ filters: [{ field: 'active', op: 'eq', value: true }], pageSize: 2 });
    expect(res.status).toBeLessThan(300);
    expect(res.body.total).toBe(4);
    expect(res.body.rows.length).toBe(2);
  });

  describe('RBAC', () => {
    const newProduct = { sku: 'E2E-1', name: 'E2E Widget', category_id: 1, price: 5, stock: 1, active: true };

    it('viewer cannot create (403)', async () => {
      const res = await request(server).post('/api/data/public.products').set('x-role', 'viewer').send(newProduct);
      expect(res.status).toBe(403);
    });

    it('editor can create', async () => {
      const res = await request(server).post('/api/data/public.products').set('x-role', 'editor').send(newProduct);
      expect(res.status).toBeLessThan(300);
      expect(res.body.id).toBeGreaterThan(5);
    });

    it('viewer cannot execute a procedure (403)', async () => {
      const res = await request(server).post('/api/exec/public.recalc_customer_loyalty').set('x-role', 'viewer').send({ customer_id: 1 });
      expect(res.status).toBe(403);
    });
  });

  it('POST /api/exec/:id -> runs a function (editor)', async () => {
    const res = await request(server).post('/api/exec/public.get_low_stock_products').set('x-role', 'editor').send({ threshold: 10 });
    expect(res.status).toBeLessThan(300);
    expect(res.body.rowCount).toBeGreaterThanOrEqual(3);
  });

  it('GET /api/pages -> returns the seeded Store Admin page', async () => {
    const res = await request(server).get('/api/pages');
    expect(res.status).toBe(200);
    const page = res.body.find((p: any) => p.route === '/store-admin');
    expect(page).toBeDefined();
    expect(page.blocks.map((b: any) => b.component)).toEqual(
      expect.arrayContaining(['KPI', 'DataGrid', 'Form', 'DetailView', 'ProcedureRunner']),
    );
  });

  describe('Architecture Repository governance', () => {
    it('versions an override and exposes its history', async () => {
      await request(server).post('/api/catalog/public.products/override').set('x-role', 'admin').send({ label: 'Catalogue' });
      await request(server).post('/api/catalog/public.products/override').set('x-role', 'editor').send({ hiddenFields: ['description'] });

      const res = await request(server).get('/api/repository/overrides/public.products/versions').set('x-role', 'editor');
      expect(res.status).toBe(200);
      expect(res.body.length).toBeGreaterThanOrEqual(2);
      expect(res.body[0].updatedBy).toBe('admin');
    });

    it('reverts an override to an earlier version', async () => {
      const res = await request(server).post('/api/repository/overrides/public.products/revert/1').set('x-role', 'admin');
      expect(res.status).toBeLessThan(300);
      const current = await request(server).get('/api/catalog/public.products').set('x-role', 'viewer');
      expect(current.body.label).toBe('Catalogue');
    });

    it('records a data mutation in the audit log', async () => {
      await request(server).post('/api/data/public.products').set('x-role', 'editor').send({ sku: 'AUD-1', name: 'Audited', category_id: 1, price: 1, stock: 1, active: true });
      const res = await request(server).get('/api/repository/audit?action=data.create').set('x-role', 'admin');
      expect(res.status).toBe(200);
      expect(res.body.length).toBeGreaterThanOrEqual(1);
      expect(res.body[0].actor).toBe('editor');
    });

    it('denies the audit log to a viewer (RBAC)', async () => {
      const res = await request(server).get('/api/repository/audit').set('x-role', 'viewer');
      expect(res.status).toBe(403);
    });
  });

  describe('Two-layer model (consumer baseline vs developer workspace)', () => {
    it('developer workspace override is invisible to the consumer baseline', async () => {
      const ov = await request(server).post('/api/workspace/sources/public.customers/override').set('x-role', 'editor').send({ label: 'Workspace Customers' });
      expect(ov.status).toBeLessThan(300);

      const dev = await request(server).get('/api/workspace/catalog?view=developer');
      const con = await request(server).get('/api/workspace/catalog?view=consumer');
      expect(dev.body.find((s: any) => s.id === 'public.customers').label).toBe('Workspace Customers');
      // consumer baseline keeps the seeded base label, untouched
      expect(con.body.find((s: any) => s.id === 'public.customers').label).not.toBe('Workspace Customers');
    });

    it('a viewer cannot modify the workspace (persona RBAC)', async () => {
      const res = await request(server).post('/api/workspace/sources/public.products/override').set('x-role', 'viewer').send({ label: 'nope' });
      expect(res.status).toBe(403);
    });

    it('hard delete hides the source in developer view but keeps it in the baseline', async () => {
      await request(server).delete('/api/workspace/sources/public.order_items').set('x-role', 'editor');
      const dev = await request(server).get('/api/workspace/catalog?view=developer');
      const con = await request(server).get('/api/workspace/catalog?view=consumer');
      expect(dev.body.some((s: any) => s.id === 'public.order_items')).toBe(false);
      expect(con.body.some((s: any) => s.id === 'public.order_items')).toBe(true);
    });

    it('only an admin can publish; publishing promotes the workspace into the baseline', async () => {
      const denied = await request(server).post('/api/workspace/publish').set('x-role', 'editor');
      expect(denied.status).toBe(403);

      const published = await request(server).post('/api/workspace/publish').set('x-role', 'admin');
      expect(published.status).toBeLessThan(300);
      // the earlier workspace override for customers is now in the consumer baseline
      const con = await request(server).get('/api/workspace/catalog?view=consumer');
      expect(con.body.find((s: any) => s.id === 'public.customers').label).toBe('Workspace Customers');
    });
  });
});
