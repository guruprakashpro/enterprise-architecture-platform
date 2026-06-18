import { BadRequestException } from '@nestjs/common';
import type { PageDefinition } from '@platform/shared';
import { ArchitectureRepositoryService } from './architecture-repository.service';
import { InMemoryRepositoryStore } from './in-memory.store';

describe('ArchitectureRepositoryService (versioning + audit)', () => {
  let repo: ArchitectureRepositoryService;

  beforeEach(() => {
    repo = new ArchitectureRepositoryService(new InMemoryRepositoryStore());
  });

  describe('overrides', () => {
    it('versions every change and merges with the previous value', () => {
      const v1 = repo.saveOverride('public.products', { label: 'Catalogue' }, 'alice');
      const v2 = repo.saveOverride('public.products', { hiddenFields: ['description'] }, 'bob');
      expect(v1.version).toBe(1);
      expect(v2.version).toBe(2);
      // merged latest value retains the earlier label
      expect(repo.getOverride('public.products')).toEqual({ label: 'Catalogue', hiddenFields: ['description'] });
      expect(repo.overrideHistory('public.products')).toHaveLength(2);
      expect(repo.overrideHistory('public.products')[0].updatedBy).toBe('alice');
    });

    it('reverts to an earlier version as a new version', () => {
      repo.saveOverride('public.products', { label: 'A' }, 'alice'); // v1
      repo.saveOverride('public.products', { label: 'B' }, 'bob'); // v2
      const reverted = repo.revertOverride('public.products', 1, 'carol'); // v3 == v1 value
      expect(reverted.version).toBe(3);
      expect(repo.getOverride('public.products')!.label).toBe('A');
    });

    it('rejects reverting to a non-existent version', () => {
      repo.saveOverride('public.products', { label: 'A' }, 'alice');
      expect(() => repo.revertOverride('public.products', 99, 'x')).toThrow(BadRequestException);
    });
  });

  describe('pages', () => {
    const page = (title: string): PageDefinition => ({ route: '/p', title, blocks: [] });

    it('versions page saves and supports revert', () => {
      repo.savePage(page('One'), 'alice');
      repo.savePage(page('Two'), 'bob');
      expect(repo.getPage('/p')!.title).toBe('Two');
      expect(repo.pageHistory('/p')).toHaveLength(2);
      repo.revertPage('/p', 1, 'carol');
      expect(repo.getPage('/p')!.title).toBe('One');
      expect(repo.pageHistory('/p')).toHaveLength(3);
    });
  });

  describe('audit', () => {
    it('records events and filters by target/actor/action, newest first', () => {
      repo.audit('alice', 'data.create', 'public.products', { id: 1 });
      repo.audit('bob', 'data.delete', 'public.orders', { id: 2 });
      repo.saveOverride('public.products', { label: 'X' }, 'alice'); // also audited

      const all = repo.listAudit();
      expect(all.length).toBe(3);
      expect(all[0].action).toBe('override.update'); // newest first

      expect(repo.listAudit({ actor: 'bob' })).toHaveLength(1);
      expect(repo.listAudit({ target: 'public.products' })).toHaveLength(2);
      expect(repo.listAudit({ action: 'data.delete' })[0].details).toEqual({ id: 2 });
    });
  });
});
