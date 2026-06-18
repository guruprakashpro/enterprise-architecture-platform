import type { RawColumn } from '@platform/shared';
import type { RawRoutine, RawTable, Row } from './provider-types';

/**
 * Enterprise Architecture Platform — Business Architecture Subsystem schema,
 * implemented from "ENTERPRISE ARCHITECTURE PLATFORM.docx" (TOGAF Standard Content
 * Metamodel, MS SQL Server backend). Tables live under the `ea` schema. Column
 * and table names are kept as specified in the document (PascalCase).
 *
 * The document's own concepts line up with platform features already built:
 *   - Draft staging gateway (WorkflowRequest / EAStaging) ≈ the developer workspace
 *   - Immutable audit ledger (AuditHistory)               ≈ the repository audit log
 *   - Multi-tenancy (TenantID + RLS)                       ≈ tenant-scoped queries
 */

const ENUMS = {
  visibility: ['TENANT', 'GLOBAL', 'SHARED'],
  yn: ['Y', 'N'],
  driverType: ['INTERNAL', 'EXTERNAL', 'REGULATORY'],
  elementType: ['VISION', 'GOAL', 'OBJECTIVE', 'KPI_TARGET'],
  unit: ['PERCENTAGE', 'CURRENCY', 'COUNT', 'DAYS'],
  serviceType: ['INTERNAL', 'EXTERNAL'],
  productStatus: ['ACTIVE', 'DEPRECATED', 'PLANNED'],
  actorType: ['HUMAN', 'MACHINE_AGENT', 'EXTERNAL_PARTNER'],
  bridgeType: ['REALIZES', 'MOTIVATES', 'OWNS', 'SERVES', 'ASSIGNED_TO'],
  operationType: ['CREATE', 'UPDATE', 'DELETE'],
  auditOp: ['INSERT', 'UPDATE', 'DELETE'],
  requestStatus: ['PENDING', 'APPROVED', 'REJECTED'],
  workflowStage: ['Draft', 'Pending_L1_Approval', 'Pending_L2_Approval', 'Merged'],
} as const;

function col(name: string, dataType: string, extra: Partial<RawColumn> = {}): RawColumn {
  return { name, dataType, nullable: false, isPrimaryKey: false, isGenerated: false, ...extra };
}

/** Global Metadata Column Layout (§3.1) — present on every core domain entity. */
function metaColumns(): RawColumn[] {
  return [
    col('ID', 'bigint', { isPrimaryKey: true, isGenerated: true }),
    col('EARefID', 'varchar', { maxLength: 30 }),
    col('TenantID', 'bigint'),
    col('VisibilityScope', 'varchar', { maxLength: 30, enumValues: [...ENUMS.visibility] }),
    col('SharedFlag', 'char', { maxLength: 1, enumValues: [...ENUMS.yn] }),
    col('CreatedBy', 'varchar', { maxLength: 100 }),
    col('CreatedDate', 'datetime2', { isGenerated: true }),
    col('UpdatedBy', 'varchar', { maxLength: 100, nullable: true }),
    col('UpdatedDate', 'datetime2', { nullable: true }),
    col('IsActive', 'char', { maxLength: 1, enumValues: [...ENUMS.yn] }),
  ];
}

/** A core entity = global metadata + its own columns. */
function entity(name: string, description: string, own: RawColumn[]): RawTable {
  return { schema: 'ea', name, kind: 'table', description, primaryKey: ['ID'], columns: [...metaColumns(), ...own] };
}

const ref = (source: string, field: string, displayField: string) => ({ source, field, displayField });

export function eapTables(): RawTable[] {
  return [
    // ---- Strategy & Motivation Layer (§4) ----
    entity('Driver', 'Internal/external forces influencing the organization.', [
      col('Name', 'varchar', { maxLength: 255 }),
      col('Description', 'text', { nullable: true }),
      col('DriverType', 'varchar', { maxLength: 50, enumValues: [...ENUMS.driverType] }),
    ]),
    entity('StrategicElement', 'Visions, goals and objectives in a self-referencing hierarchy.', [
      col('Name', 'varchar', { maxLength: 255 }),
      col('Description', 'text', { nullable: true }),
      col('ElementType', 'varchar', { maxLength: 50, enumValues: [...ENUMS.elementType] }),
      col('ParentStrategicElementID', 'bigint', { nullable: true, references: ref('ea.StrategicElement', 'ID', 'Name') }),
      col('TargetDate', 'date', { nullable: true }),
    ]),
    entity('Measure', 'KPIs evaluating strategic element attainment.', [
      col('StrategicElementID', 'bigint', { references: ref('ea.StrategicElement', 'ID', 'Name') }),
      col('Name', 'varchar', { maxLength: 255 }),
      col('UnitOfMeasure', 'varchar', { maxLength: 50, enumValues: [...ENUMS.unit] }),
      col('TargetValue', 'decimal'),
    ]),
    // ---- Core Business Architecture Layer (§5) ----
    entity('BusinessCapability', 'What the enterprise does to generate value.', [
      col('Name', 'varchar', { maxLength: 255 }),
      col('Description', 'text', { nullable: true }),
      col('CapabilityLevel', 'int'),
      col('ParentCapabilityID', 'bigint', { nullable: true, references: ref('ea.BusinessCapability', 'ID', 'Name') }),
    ]),
    entity('BusinessFunction', 'Groupings of continuous business operations.', [
      col('Name', 'varchar', { maxLength: 255 }),
      col('Description', 'text', { nullable: true }),
    ]),
    entity('BusinessProcess', 'Sequenced operational activities.', [
      col('Name', 'varchar', { maxLength: 255 }),
      col('Description', 'text', { nullable: true }),
      col('ProcessVersion', 'varchar', { maxLength: 20, nullable: true }),
    ]),
    entity('BusinessService', 'Exposed functionality delivered to actors/domains.', [
      col('Name', 'varchar', { maxLength: 255 }),
      col('Description', 'text', { nullable: true }),
      col('ServiceType', 'varchar', { maxLength: 50, enumValues: [...ENUMS.serviceType] }),
    ]),
    entity('ValueStream', 'End-to-end value-add actions for a stakeholder.', [
      col('Name', 'varchar', { maxLength: 255 }),
      col('Description', 'text', { nullable: true }),
    ]),
    entity('Product', 'Bundled services/goods brought to market.', [
      col('Name', 'varchar', { maxLength: 255 }),
      col('Description', 'text', { nullable: true }),
      col('ProductStatus', 'varchar', { maxLength: 30, enumValues: [...ENUMS.productStatus] }),
    ]),
    // ---- Organizational Architecture Layer (§6) ----
    entity('OrganizationUnit', 'Formal hierarchical department tree.', [
      col('Name', 'varchar', { maxLength: 255 }),
      col('Description', 'text', { nullable: true }),
      col('ParentOrgUnitID', 'bigint', { nullable: true, references: ref('ea.OrganizationUnit', 'ID', 'Name') }),
    ]),
    entity('Actor', 'People, groups, or systems operating workflows.', [
      col('Name', 'varchar', { maxLength: 255 }),
      col('Description', 'text', { nullable: true }),
      col('ActorType', 'varchar', { maxLength: 50, enumValues: [...ENUMS.actorType] }),
    ]),
    entity('Role', 'Operational responsibility profiles assigned to actors.', [
      col('Title', 'varchar', { maxLength: 255 }),
      col('Description', 'text', { nullable: true }),
    ]),
    // ---- Polymorphic Relationship Engine (§7) ----
    {
      schema: 'ea',
      name: 'EABridge',
      kind: 'table',
      description: 'Polymorphic junction mapping any source entity to any target entity.',
      primaryKey: ['BridgeID'],
      columns: [
        col('BridgeID', 'bigint', { isPrimaryKey: true, isGenerated: true }),
        col('SourceReference', 'bigint'),
        col('TargetReference', 'bigint'),
        col('SourceType', 'varchar', { maxLength: 50 }),
        col('TargetType', 'varchar', { maxLength: 50 }),
        col('BridgeType', 'varchar', { maxLength: 50, enumValues: [...ENUMS.bridgeType] }),
        col('TenantID', 'bigint'),
        col('CreatedBy', 'varchar', { maxLength: 100 }),
        col('CreatedDate', 'datetime2', { isGenerated: true }),
      ],
    },
    // ---- Governance, Staging & Audit (§8) ----
    {
      schema: 'ea',
      name: 'WorkflowRequest',
      kind: 'table',
      description: 'Authorization pipeline for staged state changes.',
      primaryKey: ['RequestID'],
      columns: [
        col('RequestID', 'bigint', { isPrimaryKey: true, isGenerated: true }),
        col('TenantID', 'bigint'),
        col('EntityType', 'varchar', { maxLength: 50 }),
        col('OperationType', 'varchar', { maxLength: 20, enumValues: [...ENUMS.operationType] }),
        col('Status', 'varchar', { maxLength: 30, enumValues: [...ENUMS.requestStatus] }),
        col('RequestedBy', 'varchar', { maxLength: 100 }),
        col('RequestDate', 'datetime2', { isGenerated: true }),
        col('ReviewedBy', 'varchar', { maxLength: 100, nullable: true }),
        col('ReviewDate', 'datetime2', { nullable: true }),
        col('Comments', 'text', { nullable: true }),
      ],
    },
    {
      schema: 'ea',
      name: 'EAStaging',
      kind: 'table',
      description: 'Provisional JSON payloads pending review and merge.',
      primaryKey: ['StagingID'],
      columns: [
        col('StagingID', 'bigint', { isPrimaryKey: true, isGenerated: true }),
        col('RequestID', 'bigint', { references: ref('ea.WorkflowRequest', 'RequestID', 'EntityType') }),
        col('TenantID', 'bigint'),
        col('TargetID', 'bigint', { nullable: true }),
        col('StagedData', 'jsonb'),
        col('WorkflowStage', 'varchar', { maxLength: 50, enumValues: [...ENUMS.workflowStage] }),
        col('CreatedDate', 'datetime2', { isGenerated: true }),
      ],
    },
    {
      schema: 'ea',
      name: 'AuditHistory',
      kind: 'table',
      description: 'Immutable historic ledger of structural deltas.',
      primaryKey: ['AuditID'],
      columns: [
        col('AuditID', 'bigint', { isPrimaryKey: true, isGenerated: true }),
        col('SourceID', 'bigint'),
        col('EntityType', 'varchar', { maxLength: 50 }),
        col('OperationType', 'varchar', { maxLength: 20, enumValues: [...ENUMS.auditOp] }),
        col('ChangedFields', 'jsonb', { nullable: true }),
        col('VersionNo', 'int'),
        col('ChangedBy', 'varchar', { maxLength: 100 }),
        col('ChangeTimestamp', 'datetime2', { isGenerated: true }),
      ],
    },
  ];
}

export function eapRoutines(): RawRoutine[] {
  const processCols = eapTables().find((t) => t.name === 'BusinessProcess')!.columns;
  const strategicCols = eapTables().find((t) => t.name === 'StrategicElement')!.columns;
  return [
    {
      schema: 'ea',
      name: 'get_capability_process_lineage',
      kind: 'function',
      description: 'Capability-to-Process lineage (§10.1): processes a capability REALIZES, via EABridge.',
      params: [{ name: 'TenantID', dataType: 'bigint', required: true }],
      resultColumns: processCols,
    },
    {
      schema: 'ea',
      name: 'get_strategic_breakdown',
      kind: 'function',
      description: 'Recursive strategic breakdown (§10.2): the strategy hierarchy for a tenant.',
      params: [{ name: 'TenantID', dataType: 'bigint', required: true }],
      resultColumns: strategicCols,
    },
  ];
}

// ---------------------------------------------------------------------------
// Seed data + routine execution
// ---------------------------------------------------------------------------

const META_DEFAULTS = {
  TenantID: 1,
  VisibilityScope: 'TENANT',
  SharedFlag: 'N',
  CreatedBy: 'architect',
  CreatedDate: new Date('2026-06-16').toISOString(),
  UpdatedBy: null,
  UpdatedDate: null,
  IsActive: 'Y',
};

/** Build a core-entity row with the global metadata defaults applied. */
function e(ID: number, EARefID: string, fields: Row): Row {
  return { ID, EARefID, ...META_DEFAULTS, ...fields };
}

export function eapSeed(): { data: Record<string, Row[]>; sequences: Record<string, number> } {
  const data: Record<string, Row[]> = {
    'ea.Driver': [
      e(1, 'DRV-001', { Name: 'Regulatory Compliance Shift', Description: 'New financial reporting regulation.', DriverType: 'REGULATORY' }),
      e(2, 'DRV-002', { Name: 'Competitor Disruption', Description: 'New entrant with lower pricing.', DriverType: 'EXTERNAL' }),
    ],
    'ea.StrategicElement': [
      e(1, 'SE-001', { Name: 'Become market leader', Description: 'Top market share by 2028.', ElementType: 'VISION', ParentStrategicElementID: null, TargetDate: null }),
      e(2, 'SE-002', { Name: 'Grow revenue 20%', Description: 'YoY revenue growth.', ElementType: 'GOAL', ParentStrategicElementID: 1, TargetDate: null }),
      e(3, 'SE-003', { Name: 'Launch new product line', Description: 'Premium tier launch.', ElementType: 'OBJECTIVE', ParentStrategicElementID: 2, TargetDate: '2026-12-31' }),
      e(4, 'SE-004', { Name: 'NPS >= 50', Description: 'Customer advocacy target.', ElementType: 'KPI_TARGET', ParentStrategicElementID: 2, TargetDate: null }),
    ],
    'ea.Measure': [
      e(1, 'MSR-001', { StrategicElementID: 4, Name: 'Net Promoter Score', UnitOfMeasure: 'PERCENTAGE', TargetValue: 50 }),
      e(2, 'MSR-002', { StrategicElementID: 2, Name: 'Annual Recurring Revenue', UnitOfMeasure: 'CURRENCY', TargetValue: 1000000 }),
    ],
    'ea.BusinessCapability': [
      e(1, 'CAP-001', { Name: 'Customer Management', Description: 'Manage customer lifecycle.', CapabilityLevel: 1, ParentCapabilityID: null }),
      e(2, 'CAP-002', { Name: 'Billing Management', Description: 'Invoicing and payment.', CapabilityLevel: 2, ParentCapabilityID: 1 }),
      e(3, 'CAP-003', { Name: 'Risk Management', Description: 'Identify and mitigate risk.', CapabilityLevel: 1, ParentCapabilityID: null }),
    ],
    'ea.BusinessFunction': [
      e(1, 'FUN-001', { Name: 'Corporate Legal Services', Description: 'Legal mandate.' }),
      e(2, 'FUN-002', { Name: 'Finance Operations', Description: 'Financial operations.' }),
    ],
    'ea.BusinessProcess': [
      e(1, 'PROC-001', { Name: 'Supplier Invoice Processing', Description: 'AP invoice workflow.', ProcessVersion: '1.0' }),
      e(2, 'PROC-002', { Name: 'Customer Onboarding', Description: 'KYC + activation.', ProcessVersion: '2.1' }),
      e(3, 'PROC-003', { Name: 'Credit Risk Assessment', Description: 'Score-based assessment.', ProcessVersion: '1.3' }),
    ],
    'ea.BusinessService': [
      e(1, 'SVC-001', { Name: 'Credit Score Verification Service', Description: 'External bureau check.', ServiceType: 'EXTERNAL' }),
    ],
    'ea.ValueStream': [e(1, 'VS-001', { Name: 'Order-to-Cash', Description: 'Quote through payment.' })],
    'ea.Product': [e(1, 'PRD-001', { Name: 'Premium Account', Description: 'Top-tier offering.', ProductStatus: 'ACTIVE' })],
    'ea.OrganizationUnit': [
      e(1, 'ORG-001', { Name: 'Risk Management Division', Description: 'Enterprise risk.', ParentOrgUnitID: null }),
      e(2, 'ORG-002', { Name: 'Finance Department', Description: 'Corporate finance.', ParentOrgUnitID: null }),
    ],
    'ea.Actor': [
      e(1, 'ACT-001', { Name: 'Credit Underwriting Team', Description: 'Human underwriters.', ActorType: 'HUMAN' }),
      e(2, 'ACT-002', { Name: 'Fraud Detection Engine', Description: 'Automated scoring agent.', ActorType: 'MACHINE_AGENT' }),
    ],
    'ea.Role': [
      e(1, 'ROL-001', { Title: 'Senior Credit Underwriter', Description: 'Approves credit decisions.' }),
      e(2, 'ROL-002', { Title: 'Compliance Officer', Description: 'Owns regulatory adherence.' }),
    ],
    'ea.EABridge': [
      bridge(1, 2, 'BusinessCapability', 1, 'BusinessProcess', 'REALIZES'),
      bridge(2, 3, 'BusinessCapability', 3, 'BusinessProcess', 'REALIZES'),
      bridge(3, 1, 'BusinessCapability', 2, 'BusinessProcess', 'REALIZES'),
      bridge(4, 2, 'StrategicElement', 1, 'BusinessCapability', 'MOTIVATES'),
      bridge(5, 1, 'OrganizationUnit', 3, 'BusinessCapability', 'OWNS'),
    ],
    'ea.WorkflowRequest': [
      { RequestID: 1, TenantID: 1, EntityType: 'BusinessCapability', OperationType: 'CREATE', Status: 'PENDING', RequestedBy: 'architect', RequestDate: new Date('2026-06-16').toISOString(), ReviewedBy: null, ReviewDate: null, Comments: null },
      { RequestID: 2, TenantID: 1, EntityType: 'BusinessProcess', OperationType: 'UPDATE', Status: 'APPROVED', RequestedBy: 'architect', RequestDate: new Date('2026-06-16').toISOString(), ReviewedBy: 'governance', ReviewDate: new Date('2026-06-17').toISOString(), Comments: 'Approved after L1 review.' },
    ],
    'ea.EAStaging': [
      { StagingID: 1, RequestID: 1, TenantID: 1, TargetID: null, StagedData: { Name: 'Partner Management', Description: 'Proposed new capability.', CapabilityLevel: 1 }, WorkflowStage: 'Pending_L1_Approval', CreatedDate: new Date('2026-06-16').toISOString() },
    ],
    'ea.AuditHistory': [
      { AuditID: 1, SourceID: 2, EntityType: 'BusinessCapability', OperationType: 'INSERT', ChangedFields: { Name: 'Billing Management' }, VersionNo: 1, ChangedBy: 'architect', ChangeTimestamp: new Date('2026-06-16').toISOString() },
    ],
  };

  const sequences: Record<string, number> = {
    'ea.Driver': 2, 'ea.StrategicElement': 4, 'ea.Measure': 2, 'ea.BusinessCapability': 3,
    'ea.BusinessFunction': 2, 'ea.BusinessProcess': 3, 'ea.BusinessService': 1, 'ea.ValueStream': 1,
    'ea.Product': 1, 'ea.OrganizationUnit': 2, 'ea.Actor': 2, 'ea.Role': 2,
    'ea.EABridge': 5, 'ea.WorkflowRequest': 2, 'ea.EAStaging': 1, 'ea.AuditHistory': 1,
  };
  return { data, sequences };
}

function bridge(BridgeID: number, SourceReference: number, SourceType: string, TargetReference: number, TargetType: string, BridgeType: string): Row {
  return { BridgeID, SourceReference, TargetReference, SourceType, TargetType, BridgeType, TenantID: 1, CreatedBy: 'architect', CreatedDate: new Date('2026-06-16').toISOString() };
}

/** Execute an EAP routine; returns null if the name is not an EAP routine. */
export function eapExec(name: string, args: Record<string, unknown>, store: (id: string) => Row[]): Row[] | null {
  const tenant = Number(args.TenantID);
  switch (name) {
    case 'get_capability_process_lineage': {
      const bridges = store('ea.EABridge').filter(
        (b) => b.SourceType === 'BusinessCapability' && b.TargetType === 'BusinessProcess' && b.BridgeType === 'REALIZES' && b.TenantID === tenant,
      );
      const ids = new Set(bridges.map((b) => b.TargetReference));
      return store('ea.BusinessProcess').filter((p) => ids.has(p.ID) && p.IsActive === 'Y');
    }
    case 'get_strategic_breakdown': {
      return store('ea.StrategicElement')
        .filter((s) => s.TenantID === tenant && s.IsActive === 'Y')
        .sort((a, b) => Number(a.ParentStrategicElementID ?? 0) - Number(b.ParentStrategicElementID ?? 0));
    }
    default:
      return null;
  }
}
