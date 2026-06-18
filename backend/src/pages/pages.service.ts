import { Injectable, NotFoundException } from '@nestjs/common';
import type { PageDefinition } from '@platform/shared';
import { ArchitectureRepositoryService } from '../repository/architecture-repository.service';

/**
 * Page Definitions produced by the Designer and consumed by the Renderer. Stored
 * in the Architecture Repository, so every save is versioned and audited and can
 * be reverted. Seeded with an example "Store Admin" page exercising every
 * component type.
 */
@Injectable()
export class PagesService {
  constructor(private readonly repo: ArchitectureRepositoryService) {
    this.seed();
  }

  list(): PageDefinition[] {
    return this.repo.listPages();
  }

  get(route: string): PageDefinition {
    const page = this.repo.getPage(route);
    if (!page) throw new NotFoundException(`No page for route '${route}'.`);
    return page;
  }

  save(page: PageDefinition, actor = 'system'): PageDefinition {
    return this.repo.savePage(page, actor).value;
  }

  private seed(): void {
    if (this.repo.getPage('/store-admin')) return;
    const storeAdmin: PageDefinition = {
      route: '/store-admin',
      title: 'Store Admin',
      blocks: [
        { id: 'kpi-low-stock', component: 'KPI', sourceId: 'public.get_low_stock_products', config: { title: 'Low-stock products (<= 10)', confirm: false, threshold: 10 } },
        { id: 'grid-products', component: 'DataGrid', sourceId: 'public.products', config: { title: 'Products', columns: ['sku', 'name', 'category_id', 'price', 'stock', 'active'], pageSize: 10, defaultSort: { field: 'name', dir: 'asc' } } },
        { id: 'form-product', component: 'Form', sourceId: 'public.products', config: { title: 'Add / edit product' } },
        { id: 'grid-orders', component: 'DataGrid', sourceId: 'public.orders', config: { title: 'Sales Orders', columns: ['id', 'customer_id', 'status', 'total', 'created_at'], pageSize: 10 } },
        { id: 'detail-customer', component: 'DetailView', sourceId: 'public.customers', config: { title: 'Customer detail' } },
        { id: 'proc-loyalty', component: 'ProcedureRunner', sourceId: 'public.recalc_customer_loyalty', config: { title: 'Recalculate loyalty', confirm: true } },
      ],
    };
    this.repo.savePage(storeAdmin, 'system');

    // Enterprise Architecture Platform — Business Architecture cockpit.
    const eaArchitecture: PageDefinition = {
      route: '/ea-architecture',
      title: 'Enterprise Architecture — Business Architecture',
      blocks: [
        { id: 'kpi-capabilities', component: 'KPI', sourceId: 'ea.BusinessCapability', config: { title: 'Business Capabilities' } },
        { id: 'kpi-pending', component: 'KPI', sourceId: 'ea.WorkflowRequest', config: { title: 'Workflow Requests' } },
        { id: 'grid-capabilities', component: 'DataGrid', sourceId: 'ea.BusinessCapability', config: { title: 'Business Capabilities', columns: ['EARefID', 'Name', 'CapabilityLevel', 'ParentCapabilityID', 'IsActive'], pageSize: 10 } },
        { id: 'grid-strategy', component: 'DataGrid', sourceId: 'ea.StrategicElement', config: { title: 'Strategy & Motivation', columns: ['EARefID', 'Name', 'ElementType', 'ParentStrategicElementID', 'TargetDate'], pageSize: 10 } },
        { id: 'grid-bridge', component: 'DataGrid', sourceId: 'ea.EABridge', config: { title: 'Relationship Engine (EABridge)', columns: ['BridgeID', 'SourceType', 'SourceReference', 'BridgeType', 'TargetType', 'TargetReference'], pageSize: 10 } },
        { id: 'form-capability', component: 'Form', sourceId: 'ea.BusinessCapability', config: { title: 'New Business Capability' } },
        { id: 'grid-staging', component: 'DataGrid', sourceId: 'ea.EAStaging', config: { title: 'Staging Gateway', columns: ['StagingID', 'RequestID', 'WorkflowStage', 'TargetID'], pageSize: 10 } },
        { id: 'grid-audit', component: 'DataGrid', sourceId: 'ea.AuditHistory', config: { title: 'Audit Ledger', columns: ['AuditID', 'EntityType', 'OperationType', 'VersionNo', 'ChangedBy', 'ChangeTimestamp'], pageSize: 10 } },
        { id: 'proc-lineage', component: 'ProcedureRunner', sourceId: 'ea.get_capability_process_lineage', config: { title: 'Capability → Process Lineage', TenantID: 1 } },
      ],
    };
    this.repo.savePage(eaArchitecture, 'system');
  }
}
