import { Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import { RequireCapability, RolesGuard } from '../auth/roles';
import { ArchitectureRepositoryService } from './architecture-repository.service';

/**
 * Governance surface for the Architecture Repository: version history, revert,
 * and the audit trail. All mutating/sensitive routes require the `update`
 * capability (viewer is denied), and the acting role is captured for audit.
 */
@Controller('api/repository')
@UseGuards(RolesGuard)
export class RepositoryController {
  constructor(private readonly repo: ArchitectureRepositoryService) {}

  @Get('overrides/:id/versions')
  @RequireCapability('read')
  overrideVersions(@Param('id') id: string) {
    return this.repo.overrideHistory(id);
  }

  @Post('overrides/:id/revert/:version')
  @RequireCapability('update')
  revertOverride(@Param('id') id: string, @Param('version') version: string, @Headers('x-role') role = 'system') {
    return this.repo.revertOverride(id, Number(version), role);
  }

  @Get('pages/:slug/versions')
  @RequireCapability('read')
  pageVersions(@Param('slug') slug: string) {
    return this.repo.pageHistory(`/${slug}`);
  }

  @Post('pages/:slug/revert/:version')
  @RequireCapability('update')
  revertPage(@Param('slug') slug: string, @Param('version') version: string, @Headers('x-role') role = 'system') {
    return this.repo.revertPage(`/${slug}`, Number(version), role);
  }

  @Get('audit')
  @RequireCapability('update')
  audit(@Query('target') target?: string, @Query('actor') actor?: string, @Query('action') action?: string) {
    return this.repo.listAudit({ target, actor, action });
  }
}
