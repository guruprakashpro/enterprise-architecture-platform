import { IntrospectionService } from './introspection.service';
import { MockPostgresProvider } from './mock-postgres.provider';

/** Verifies the Enterprise Architecture Platform schema introspects correctly. */
describe('EAP schema (ea.*)', () => {
  let svc: IntrospectionService;
  let db: MockPostgresProvider;

  beforeEach(() => {
    db = new MockPostgresProvider();
    svc = new IntrospectionService(db);
  });

  const sources = () => svc.introspect();
  const byId = (id: string) => sources().find((s) => s.id === id)!;

  it('introspects all 16 EAP tables plus the 2 lineage functions', () => {
    const ids = sources().map((s) => s.id);
    for (const t of [
      'ea.Driver', 'ea.StrategicElement', 'ea.Measure', 'ea.BusinessCapability', 'ea.BusinessFunction',
      'ea.BusinessProcess', 'ea.BusinessService', 'ea.ValueStream', 'ea.Product', 'ea.OrganizationUnit',
      'ea.Actor', 'ea.Role', 'ea.EABridge', 'ea.WorkflowRequest', 'ea.EAStaging', 'ea.AuditHistory',
    ]) {
      expect(ids).toContain(t);
    }
    expect(ids).toContain('ea.get_capability_process_lineage');
    expect(ids).toContain('ea.get_strategic_breakdown');
  });

  it('applies the global metadata columns to every core entity', () => {
    const cap = byId('ea.BusinessCapability');
    const names = cap.fields.map((f) => f.name);
    for (const m of ['ID', 'EARefID', 'TenantID', 'VisibilityScope', 'SharedFlag', 'CreatedBy', 'CreatedDate', 'IsActive']) {
      expect(names).toContain(m);
    }
    expect(cap.primaryKey).toEqual(['ID']);
  });

  it('maps SQL Server types correctly', () => {
    const se = byId('ea.StrategicElement');
    expect(se.fields.find((f) => f.name === 'CreatedDate')!.uiType).toBe('datetime'); // datetime2
    expect(se.fields.find((f) => f.name === 'TargetDate')!.uiType).toBe('date');
    expect(se.fields.find((f) => f.name === 'ElementType')!.uiType).toBe('enum');
    expect(byId('ea.Measure').fields.find((f) => f.name === 'TargetValue')!.uiType).toBe('money'); // decimal + name hint
    expect(byId('ea.BusinessCapability').fields.find((f) => f.name === 'CapabilityLevel')!.uiType).toBe('number'); // int
    expect(byId('ea.EAStaging').fields.find((f) => f.name === 'StagedData')!.uiType).toBe('json'); // jsonb
  });

  it('derives the self-referencing and FK relationships', () => {
    expect(byId('ea.StrategicElement').relations).toContainEqual({ kind: 'belongsTo', localField: 'ParentStrategicElementID', target: 'ea.StrategicElement', targetField: 'ID' });
    expect(byId('ea.BusinessCapability').relations).toContainEqual({ kind: 'belongsTo', localField: 'ParentCapabilityID', target: 'ea.BusinessCapability', targetField: 'ID' });
    expect(byId('ea.Measure').relations).toContainEqual({ kind: 'belongsTo', localField: 'StrategicElementID', target: 'ea.StrategicElement', targetField: 'ID' });
    expect(byId('ea.EAStaging').relations).toContainEqual({ kind: 'belongsTo', localField: 'RequestID', target: 'ea.WorkflowRequest', targetField: 'RequestID' });
  });

  it('exposes the EABridge polymorphic engine with a BridgeType enum', () => {
    const bridge = byId('ea.EABridge');
    expect(bridge.primaryKey).toEqual(['BridgeID']);
    expect(bridge.fields.find((f) => f.name === 'BridgeType')!.enumValues).toContain('REALIZES');
  });

  describe('lineage routines', () => {
    it('get_capability_process_lineage returns processes realized by capabilities', () => {
      const rows = db.execRoutine('get_capability_process_lineage', { TenantID: 1 });
      const names = rows.map((r) => r.Name).sort();
      // bridges: cap2→proc1, cap3→proc3, cap1→proc2 (all REALIZES)
      expect(names).toEqual(['Credit Risk Assessment', 'Customer Onboarding', 'Supplier Invoice Processing']);
    });

    it('get_strategic_breakdown returns the tenant strategy hierarchy', () => {
      const rows = db.execRoutine('get_strategic_breakdown', { TenantID: 1 });
      expect(rows).toHaveLength(4);
      expect(rows[0].ParentStrategicElementID).toBeNull(); // root first
    });
  });
});
