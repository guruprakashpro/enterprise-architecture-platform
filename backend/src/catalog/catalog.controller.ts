import { Body, Controller, Get, Headers, Param, Post, Query } from '@nestjs/common';
import type { SourceOverride } from '@platform/shared';
import { CatalogService } from './catalog.service';

@Controller('api/catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list(@Query('all') all?: string) {
    return all === 'true' ? this.catalog.listAll(true) : this.catalog.list();
  }

  @Post('refresh')
  refresh() {
    return this.catalog.refresh();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.catalog.get(id);
  }

  @Post(':id/override')
  override(@Param('id') id: string, @Body() body: SourceOverride, @Headers('x-role') role = 'system') {
    return this.catalog.setOverride(id, body, role);
  }
}
