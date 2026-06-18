import { Body, Controller, Delete, ForbiddenException, Get, Headers, Param, Post, Query } from '@nestjs/common';
import type { CatalogView, Role, SourceOverride } from '@platform/shared';
import { CatalogService } from '../catalog/catalog.service';
import { ArchitectureRepositoryService } from '../repository/architecture-repository.service';

/**
 * The two-layer surface.
 *
 *  - **Consumer baseline** is immutable: there is no endpoint here that mutates
 *    the base tier. `GET /catalog?view=consumer` returns the sealed, deployed view.
 *  - **Developer workspace** is the workable layer: developers (role `editor`+)
 *    add/override and **hard-delete** sources here without touching the baseline.
 *  - **Publish** (role `admin`) promotes the workspace into a new immutable base
 *    baseline — what the deployed artifact leverages.
 *
 * Developer authorization is persona-based (workspace is the developer's space),
 * so it is checked here rather than via the data-capability guard.
 */
@Controller('api/workspace')
export class WorkspaceController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly repo: ArchitectureRepositoryService,
  ) {}

  private requireDeveloper(role: Role): Role {
    if (role !== 'editor' && role !== 'admin') {
      throw new ForbiddenException(`Role '${role}' cannot modify the developer workspace.`);
    }
    return role;
  }

  private requireAdmin(role: Role): Role {
    if (role !== 'admin') throw new ForbiddenException(`Publishing the baseline requires the admin role.`);
    return role;
  }

  /** Either projection: consumer (immutable baseline) or developer (base + workspace). */
  @Get('catalog')
  getCatalog(@Query('view') view: CatalogView = 'consumer') {
    return this.catalog.effectiveCatalog(view === 'developer' ? 'developer' : 'consumer');
  }

  /** Inspect the raw developer overlay (what the workspace has changed). */
  @Get('overlay')
  overlay() {
    return this.repo.getAllWorkspaceOverrides();
  }

  /** Developer add/override in the workspace overlay. */
  @Post('sources/:id/override')
  override(@Param('id') id: string, @Body() body: SourceOverride, @Headers('x-role') role: Role = 'viewer') {
    this.requireDeveloper(role);
    return this.repo.saveWorkspaceOverride(id, body, role);
  }

  /** Developer HARD delete in the workspace (tombstone; baseline untouched). */
  @Delete('sources/:id')
  remove(@Param('id') id: string, @Headers('x-role') role: Role = 'viewer') {
    this.requireDeveloper(role);
    return this.repo.deleteInWorkspace(id, role);
  }

  /** Discard all developer workspace changes. */
  @Post('reset')
  reset(@Headers('x-role') role: Role = 'viewer') {
    this.requireDeveloper(role);
    this.repo.resetWorkspace(role);
    return { reset: true };
  }

  /** Promote the workspace into a new immutable baseline (deploy). Admin only. */
  @Post('publish')
  publish(@Headers('x-role') role: Role = 'viewer') {
    this.requireAdmin(role);
    const result = this.repo.publishWorkspace(role);
    this.catalog.refresh();
    return result;
  }
}
