import { Global, Module } from '@nestjs/common';
import { ArchitectureRepositoryService } from './architecture-repository.service';
import { InMemoryRepositoryStore } from './in-memory.store';
import { RepositoryController } from './repository.controller';
import { REPOSITORY_STORE, type RepositoryStore } from './repository.types';

/**
 * Wires the repository storage adapter. Defaults to the in-memory store; when
 * `DATABASE_URL` is set it lazily loads `pg`, applies the migration, hydrates the
 * cache, and uses the Postgres adapter — no other code changes.
 */
const storeProvider = {
  provide: REPOSITORY_STORE,
  useFactory: async (): Promise<RepositoryStore> => {
    const url = process.env.DATABASE_URL;
    if (url) {
      const { Pool } = await import('pg');
      const { PgRepositoryStore } = await import('./pg.store');
      const store = new PgRepositoryStore(new Pool({ connectionString: url }));
      await store.init();
      return store;
    }
    return new InMemoryRepositoryStore();
  },
};

@Global()
@Module({
  providers: [storeProvider, ArchitectureRepositoryService],
  controllers: [RepositoryController],
  exports: [ArchitectureRepositoryService],
})
export class RepositoryModule {}
