# Low-Level Design (LLD) — Metadata-Driven UI Component Platform

**Status:** as-built · **Date:** 2026-06-17 · **Companion:** [HLD.md](HLD.md) · [../DEPLOYMENT.md](../DEPLOYMENT.md)

This document describes the concrete modules, types, algorithms, endpoints, and
data model of the implementation. File paths are clickable in the repo.

---

## 1. Repository layout

```
platform/
├─ shared/src/
│  ├─ metadata.ts     DataSource, Field, Param, Relation, SourceOverride,
│  │                  PageDefinition, QueryRequest/Result, Tier, CatalogView, Role
│  └─ mapping.ts      RawColumn → UiType → defaultComponent; buildField(); humanize()
├─ backend/src/
│  ├─ introspection/  mock-postgres.provider.ts · introspection.service.ts
│  ├─ catalog/        catalog.service.ts · catalog.controller.ts
│  ├─ data/           query-builder.ts · data-gateway.service.ts · data/exec controllers
│  ├─ repository/     repository.types.ts · in-memory.store.ts · pg.store.ts ·
│  │                  architecture-repository.service.ts · repository.controller.ts ·
│  │                  migrations/001_architecture_repository.sql
│  ├─ workspace/      workspace.controller.ts (two-layer surface)
│  ├─ pages/          pages.service.ts · pages.controller.ts
│  ├─ auth/           roles.ts (RolesGuard, @RequireCapability, ROLE_CAPABILITIES)
│  └─ app.module.ts · main.ts · health.controller.ts
└─ frontend/src/
   ├─ client/         types.ts (DataClient) · http-client.ts · memory-client.ts
   ├─ components/      DataGrid · Form · DetailView · LookupSelect · ProcedureRunner ·
   │                  KPI · FieldInput · format · registry · Renderer
   ├─ designer/        compatibility.ts · Designer.tsx
   └─ context.tsx · styles.css · demo/App.tsx
```

## 2. Core data model (`shared/metadata.ts`)

```ts
DataSource {
  id: "schema.name"; kind: 'table'|'view'|'procedure'|'function';
  label; description?; capabilities: {read,create,update,delete,execute};
  primaryKey: string[]; fields: Field[]; params?: Param[]; relations: Relation[];
}
Field { name; label; dbType; uiType; nullable; isPrimaryKey; isGenerated;
        maxLength?; enumValues?; references?; defaultComponent }
SourceOverride { label?; description?; hiddenFields?; fields?; capabilities?;
                 exposed?; deleted? }     // deleted = workspace hard-delete tombstone
PageDefinition { route; title; blocks: BlockDefinition[] }
Tier = 'base' | 'workspace';   CatalogView = 'consumer' | 'developer'
```

### 2.1 Type-mapping rules (`mapping.ts`)

| Postgres type / hint | uiType | defaultComponent |
|---|---|---|
| `int*/numeric` + name matches `price\|amount\|cost\|total\|…` | `money` | `currency` |
| other numeric | `number` | `number` |
| `bool` | `boolean` | `switch` |
| `date` | `date` | `date` |
| `timestamp[tz]` | `datetime` | `datetime` |
| `json/jsonb` | `json` | `json` |
| FK (has `references`) | `fk-ref` | `lookup` |
| enum (CHECK/enum values) | `enum` | `select` |
| `text/citext` or varchar>255 | `longtext` | `text` |
| varchar ≤255 | `text` | `text` |
| `uuid` | `uuid` | `text` |

## 3. Backend modules & responsibilities

| Module | Key class(es) | Responsibility |
|---|---|---|
| Introspection | `MockPostgresProvider`, `IntrospectionService` | Read raw schema → normalize to `DataSource[]`; derive belongsTo/hasMany from FKs. **Swap point for real `pg`.** |
| Catalog | `CatalogService` | Merge introspection + override layer; resolve `consumer` vs `developer` view; honor `exposed`/`deleted`; cache consumer catalog. |
| Data | `DataGatewayService`, `query-builder.ts` | Single audited runtime: capability check → field allow-list → parameterized query / CRUD / `execRoutine`; write audit events. |
| Repository | `ArchitectureRepositoryService`, `RepositoryStore` (`InMemory`/`Pg`) | Versioned overrides + pages (history, revert); append-only audit; base vs workspace tiers; `publishWorkspace`. |
| Workspace | `WorkspaceController` | Two-layer HTTP surface; persona authZ (editor+ for workspace, admin for publish). |
| Pages | `PagesService` | Page CRUD via repository (versioned/audited); seeds "Store Admin" page. |
| Auth | `RolesGuard`, `@RequireCapability` | Capability ↔ role mapping; reads role from `x-role` (→ JWT target). |

### 3.1 Role → capability matrix (`auth/roles.ts`)

| Role | read | create | update | delete | execute |
|---|---|---|---|---|---|
| viewer | ✅ | | | | |
| editor | ✅ | ✅ | ✅ | | ✅ |
| admin | ✅ | ✅ | ✅ | ✅ | ✅ |

Workspace ops use **persona** authZ: editor+ may modify the workspace; **admin only**
may `publish`.

## 4. REST API reference

| Method & path | Cap/role | Purpose |
|---|---|---|
| `GET /health` | — | Liveness |
| `GET /api/catalog` | read | Consumer effective catalog |
| `POST /api/catalog/refresh` | — | Rebuild catalog |
| `GET /api/catalog/:id` | read | One source |
| `POST /api/catalog/:id/override` | — | Base (system) override |
| `POST /api/data/:id/query` | read | List w/ filter+sort+paginate |
| `GET /api/data/:id/:pk` | read | Read by PK |
| `POST /api/data/:id` | create | Create |
| `PATCH /api/data/:id/:pk` | update | Update |
| `DELETE /api/data/:id/:pk` | delete | Delete |
| `POST /api/exec/:id` | execute | Run procedure/function |
| `GET /api/pages` · `POST /api/pages` · `GET /api/pages/by-route/:slug` | — | Page definitions |
| `GET /api/repository/overrides/:id/versions` | read | Override history |
| `POST /api/repository/overrides/:id/revert/:version` | update | Revert override |
| `GET /api/repository/pages/:slug/versions` | read | Page history |
| `POST /api/repository/pages/:slug/revert/:version` | update | Revert page |
| `GET /api/repository/audit?target=&actor=&action=` | update | Audit log |
| `GET /api/workspace/catalog?view=consumer\|developer` | — | Two-layer catalog |
| `GET /api/workspace/overlay` | — | Raw developer overlay |
| `POST /api/workspace/sources/:id/override` | editor+ | Workspace add/override |
| `DELETE /api/workspace/sources/:id` | editor+ | Workspace **hard delete** |
| `POST /api/workspace/reset` | editor+ | Discard workspace |
| `POST /api/workspace/publish` | admin | Promote workspace → new baseline |

## 5. Architecture Repository — persistence (`repository/`)

**Port** `RepositoryStore` (synchronous; repository content is config-scale):
`putOverride/getOverride/getAllOverrides/listOverrideVersions`, the page
equivalents, and `appendAudit/listAudit`.

- **`InMemoryRepositoryStore`** — default; versions + audit in memory.
- **`PgRepositoryStore`** — used when `DATABASE_URL` is set. **Hydrated
  write-through cache**: `init()` applies the migration and loads all versions; reads
  serve from memory; writes append to Postgres (`.catch(onPersistError)`).

**Schema** (`migrations/001_architecture_repository.sql`): append-only —
`architecture_override(source_id, version, value jsonb, updated_at, updated_by, PK(source_id,version))`,
`architecture_page(route, version, …)`, `audit_log(id uuid, at, actor, action, target, details jsonb)`.

**Tier namespacing:** workspace records are stored under key `__ws__:<sourceId>`;
base getters filter that prefix out, so the workspace never leaks into the consumer
baseline.

## 6. Sequence flows

### 6.1 Read through the Data Gateway
```
Client.query(id, req)
  → DataController POST /api/data/:id/query        [RolesGuard: requires 'read']
  → DataGatewayService.query
      → CatalogService.get(id)                     (throws 404 if unexposed/deleted)
      → requireCapability('read')                  (403 if not allowed)
      → runQuery(source, rows, req)                (validate filter/sort fields vs allow-list,
                                                     paginate ≤200)
  → { rows, total, page, pageSize }
```

### 6.2 Two-layer resolution (`CatalogService.effectiveCatalog(view)`)
```
for each introspected source s:
   ov = (view=='developer') ? repo.effectiveOverride(s.id)   // base ⊕ workspace
                            : repo.getOverride(s.id)          // base only
   s' = applyOverride(s, ov)               // label/desc/caps/fields/hiddenFields
   drop s' if ov.deleted                   // hard-delete tombstone
   drop s' if not exposed
```

### 6.3 Publish (deploy)
```
WorkspaceController POST /api/workspace/publish      [admin only]
  → repo.publishWorkspace(actor)
       for each workspace overlay (non-empty):
          base[id] = merge(base[id], overlay)        // new immutable base version
       resetWorkspace()                              // clear overlay
       audit('workspace.publish')
  → CatalogService.refresh()
```

## 7. Frontend design

- **`DataClient`** interface decouples components from transport. `HttpDataClient`
  (talks to API, sends `x-role`) and `InMemoryDataClient` (fixtures for demo/tests).
- **`PlatformProvider`** loads the catalog once; `usePlatform()` exposes
  `{ client, catalog, getSource }`.
- **Components** are pure functions of `{ source, config }` and self-fetch. The
  **`COMPONENT_REGISTRY`** maps `ComponentKey → React component`.
- **`Renderer`** mounts a `PageDefinition`; **`Designer`** composes one
  (`compatibility.ts` decides which components a source supports).

## 8. Error handling & validation

| Condition | Result |
|---|---|
| Unknown filter/sort/write field | `400 BadRequest` (allow-list) |
| Missing required field / bad enum / over maxLength | `400` |
| Capability not allowed for role | `403 Forbidden` |
| Source unexposed / deleted / unknown | `404 NotFound` |
| Workspace op by viewer / publish by non-admin | `403` |
| Repository persistence failure (Pg) | logged via `onPersistError`; cache stays consistent |

## 9. Test inventory (94 total)

- **Backend (71, Jest):** introspection & mapping, catalog override/exposed,
  query-builder filters/sort/paginate/validation, Data Gateway CRUD/exec/RBAC/audit,
  repository versioning/revert/audit, two-layer (override isolation, hard delete,
  reset, publish, audit), full HTTP e2e.
- **Frontend (23, Vitest):** in-memory client, DataGrid, Form, ProcedureRunner,
  Renderer, Designer compatibility + flow.

## 10. Extensibility ("developers can add anything on top")

- **New data source / procedure** → add to `getTables()/getRoutines()` (or the real
  `pg` introspector); catalog, relations, UI auto-derive.
- **New component** → implement, register in `COMPONENT_REGISTRY`, add a
  compatibility rule.
- **New field type/component mapping** → extend `mapping.ts`.
- **Developer customizations** → workspace overlay (add/override/delete) without
  touching the immutable baseline; `publish` to promote.
