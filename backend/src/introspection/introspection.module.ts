import { Module } from '@nestjs/common';
import { MockPostgresProvider } from './mock-postgres.provider';
import { IntrospectionService } from './introspection.service';

@Module({
  providers: [MockPostgresProvider, IntrospectionService],
  exports: [MockPostgresProvider, IntrospectionService],
})
export class IntrospectionModule {}
