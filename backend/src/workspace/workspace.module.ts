import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { WorkspaceController } from './workspace.controller';

@Module({
  imports: [CatalogModule],
  controllers: [WorkspaceController],
})
export class WorkspaceModule {}
