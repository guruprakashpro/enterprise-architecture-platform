import { IntrospectionService } from '../introspection/introspection.service';
import { MockPostgresProvider } from '../introspection/mock-postgres.provider';
import { ArchitectureRepositoryService } from '../repository/architecture-repository.service';
import { InMemoryRepositoryStore } from '../repository/in-memory.store';
import { CatalogService } from '../catalog/catalog.service';

/**
 * Verifies the immutable-consumer / mutable-developer two-layer contract at the
 * service level (the controller adds only the persona authorization on top).
 */
describe('Two-layer model (consumer baseline vs developer workspace)', () => {
  let repo: ArchitectureRepositoryService;
  let catalog: CatalogService;

  beforeEach(() => {
    repo = new ArchitectureRepositoryService(new InMemoryRepositoryStore());
    catalog = new CatalogService(new IntrospectionService(new MockPostgresProvider()), repo);
  });

  const consumerIds = () => catalog.effectiveCatalog('consumer').map((s) => s.id);
  const developerIds = () => catalog.effectiveCatalog('developer').map((s) => s.id);

  it('developer override is visible to developer but NOT to the consumer baseline', () => {
    repo.saveWorkspaceOverride('public.products', { label: 'Dev Products' }, 'dev');
    expect(catalog.get('public.products', 'developer').label).toBe('Dev Products');
    expect(catalog.get('public.products', 'consumer').label).toBe('Products'); // baseline unchanged
  });

  it('hard delete in workspace removes the source from the developer view, baseline intact', () => {
    repo.deleteInWorkspace('public.products', 'dev');
    expect(developerIds()).not.toContain('public.products');
    expect(consumerIds()).toContain('public.products'); // immutable baseline still has it
  });

  it('reset discards all workspace changes', () => {
    repo.saveWorkspaceOverride('public.orders', { label: 'WIP' }, 'dev');
    repo.deleteInWorkspace('public.products', 'dev');
    expect(developerIds()).not.toContain('public.products');

    repo.resetWorkspace('dev');
    expect(developerIds()).toContain('public.products');
    expect(catalog.get('public.orders', 'developer').label).toBe('Sales Orders'); // back to baseline
  });

  it('publish promotes the workspace into the immutable baseline, then clears it', () => {
    repo.saveWorkspaceOverride('public.products', { label: 'Published Products' }, 'dev');
    // before publish, consumer is untouched
    expect(catalog.get('public.products', 'consumer').label).toBe('Products');

    const { published } = repo.publishWorkspace('admin');
    catalog.refresh();

    expect(published).toContain('public.products');
    expect(catalog.get('public.products', 'consumer').label).toBe('Published Products'); // now in baseline
    expect(repo.getAllWorkspaceOverrides()['public.products']).toEqual({}); // workspace cleared
  });

  it('publishing a workspace delete tombstones the source out of the baseline too', () => {
    repo.deleteInWorkspace('public.order_items', 'dev');
    repo.publishWorkspace('admin');
    catalog.refresh();
    expect(consumerIds()).not.toContain('public.order_items');
  });

  it('every workspace mutation is recorded in the audit trail', () => {
    repo.saveWorkspaceOverride('public.products', { label: 'X' }, 'dev');
    repo.deleteInWorkspace('public.orders', 'dev');
    repo.publishWorkspace('admin');
    const actions = repo.listAudit().map((e) => e.action);
    expect(actions).toEqual(expect.arrayContaining(['workspace.override', 'workspace.delete', 'workspace.publish']));
  });
});
