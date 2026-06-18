import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, UseGuards } from '@nestjs/common';
import type { QueryRequest } from '@platform/shared';
import { RequireCapability, RolesGuard } from '../auth/roles';
import { DataGatewayService } from './data-gateway.service';

type Row = Record<string, unknown>;

@Controller('api/data')
@UseGuards(RolesGuard)
export class DataController {
  constructor(private readonly gateway: DataGatewayService) {}

  @Post(':sourceId/query')
  @RequireCapability('read')
  query(@Param('sourceId') sourceId: string, @Body() req: QueryRequest) {
    return this.gateway.query(sourceId, req ?? {});
  }

  @Get(':sourceId/:pk')
  @RequireCapability('read')
  findOne(@Param('sourceId') sourceId: string, @Param('pk') pk: string) {
    return this.gateway.findByPk(sourceId, pk);
  }

  @Post(':sourceId')
  @RequireCapability('create')
  create(@Param('sourceId') sourceId: string, @Body() body: Row, @Headers('x-role') role = 'system') {
    return this.gateway.create(sourceId, body, role);
  }

  @Patch(':sourceId/:pk')
  @RequireCapability('update')
  update(@Param('sourceId') sourceId: string, @Param('pk') pk: string, @Body() body: Row, @Headers('x-role') role = 'system') {
    return this.gateway.update(sourceId, pk, body, role);
  }

  @Delete(':sourceId/:pk')
  @RequireCapability('delete')
  remove(@Param('sourceId') sourceId: string, @Param('pk') pk: string, @Headers('x-role') role = 'system') {
    return this.gateway.remove(sourceId, pk, role);
  }
}
