import { Body, Controller, Get, Headers, Param, Post } from '@nestjs/common';
import type { PageDefinition } from '@platform/shared';
import { PagesService } from './pages.service';

@Controller('api/pages')
export class PagesController {
  constructor(private readonly pages: PagesService) {}

  @Get()
  list() {
    return this.pages.list();
  }

  @Post()
  save(@Body() page: PageDefinition, @Headers('x-role') role = 'system') {
    return this.pages.save(page, role);
  }

  // Route is passed url-encoded, e.g. /api/pages/by-route?route=/store-admin
  @Get('by-route/:slug')
  get(@Param('slug') slug: string) {
    return this.pages.get(`/${slug}`);
  }
}
