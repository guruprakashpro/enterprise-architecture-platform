import { Module } from '@nestjs/common';
import { RepositoryModule } from './repository/repository.module';
import { IntrospectionModule } from './introspection/introspection.module';
import { CatalogModule } from './catalog/catalog.module';
import { DataModule } from './data/data.module';
import { PagesModule } from './pages/pages.module';
import { WorkspaceModule } from './workspace/workspace.module';
import { HealthController } from './health.controller';

@Module({
  imports: [RepositoryModule, IntrospectionModule, CatalogModule, DataModule, PagesModule, WorkspaceModule],
  controllers: [HealthController],
})
export class AppModule {}
