import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { IntrospectionModule } from '../introspection/introspection.module';
import { DataGatewayService } from './data-gateway.service';
import { DataController } from './data.controller';
import { ExecController } from './exec.controller';

@Module({
  imports: [CatalogModule, IntrospectionModule],
  providers: [DataGatewayService],
  controllers: [DataController, ExecController],
  exports: [DataGatewayService],
})
export class DataModule {}
