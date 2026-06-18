# Metadata-Driven UI Component Platform

Point it at a **PostgreSQL** database, and it introspects your tables and stored
procedures into a **metadata catalog**, then renders **plug-and-play** React
components (DataGrid, Form, DetailView, LookupSelect, ProcedureRunner, KPI) that a
developer drops onto a page with nothing but a `sourceId`.

> **Docs:** design rationale in [`ARCHITECTURE.md`](ARCHITECTURE.md) ·
> [High-Level Design](docs/HLD.md) · [Low-Level Design](docs/LLD.md) ·
> [Deployment (Windows & macOS)](DEPLOYMENT.md) · [TOGAF assessment](docs/TOGAF-ASSESSMENT.md)

```
platform/
├─ shared/      @platform/shared   — metadata model + dbType→uiType→component mapping (no deps)
├─ backend/     @platform/backend  — NestJS: introspection, catalog, Data Gateway, RBAC
└─ frontend/    @platform/frontend — React component library + standalone demo
```

The database is simulated by an in-memory **mock provider**
(`backend/src/introspection/`) exposing two schemas:

- `public.*` — a small e-commerce demo dataset.
- `ea.*` — the **Enterprise Architecture Platform** (TOGAF Business Architecture
  Subsystem) schema implemented from the source specification
  (`eap-schema.ts`): 16 tables across Strategy/Motivation, Core Business and
  Organization layers, the polymorphic **EABridge** relationship engine, the
  staging gateway (`WorkflowRequest`/`EAStaging`), and the immutable
  `AuditHistory` ledger — every core entity carrying the global metadata columns
  (ID, EARefID, TenantID, …). Two lineage functions
  (`get_capability_process_lineage`, `get_strategic_breakdown`) are included.

Open the **EA Platform** tab in the web demo to see the generated cockpit. The
type-mapper understands both Postgres and SQL Server types, so swapping in a real
`pg`/`mssql` driver touches only the provider; everything else already speaks the
metadata.

## Quick start

```bash
# Backend (NestJS API on :3001)
cd backend && npm install && npm start
#   GET  /api/catalog                      effective metadata
#   POST /api/data/public.products/query   read with filter/sort/paginate
#   POST /api/data/public.products         create   (x-role: editor|admin)
#   POST /api/exec/public.get_low_stock_products  run a function

# Frontend (Vite demo on :5173)
cd frontend && npm install && npm run dev
```

The demo runs **standalone by default** (in-memory client) — no backend needed.
Flip the "Source" dropdown to **Backend API** to drive the live NestJS server, and
the "Role" dropdown to watch capability-based RBAC change the UI.

## Tests

| Suite | Command | Coverage |
|---|---|---|
| Backend (Jest) | `cd backend && npm test` | **71 tests** — introspection, type mapping, FK relations, catalog override layer, CRUD, filtering/sort/pagination, procedure execution, RBAC denials, SQL-injection allow-list, versioned Architecture Repository + audit log, two-layer consumer/developer workspace + publish, full HTTP e2e |
| Frontend (Vitest) | `cd frontend && npm test` | **23 tests** — in-memory client, DataGrid, Form (create + read-only + enum), ProcedureRunner, Renderer, Designer compatibility rules + add/remove/preview flow |

## Use cases demonstrated

1. **Introspection** — tables + procedures → normalized `DataSource[]`.
2. **Type mapping** — `numeric price` → money/currency, FK → lookup, `timestamptz`
   → datetime, enum detection, text vs longtext.
3. **Override layer** — rename labels, hide fields, make a source read-only,
   un-expose a source; survives re-introspection.
4. **Generic Data Gateway** — one audited, allow-listed, parameterized path for all
   read/create/update/delete.
5. **Stored procedures / functions** — params form + result grid; mutating proc
   (`recalc_customer_loyalty`) updates customer state.
6. **RBAC** — `viewer` / `editor` / `admin` enforced server-side and reflected in
   the UI (read-only forms, hidden actions).
7. **Plug-and-play Renderer** — a `PageDefinition` JSON mounts a full page; the
   seeded "Store Admin" page exercises every component.
8. **Master/detail** — grid row → edit form, showing components composed together.
9. **Visual Designer** — pick a source, see only the components compatible with it,
   drop them on a canvas, configure (columns/page-size/title), reorder, watch a
   live preview, and export/save the `PageDefinition` JSON. Open the "Designer"
   tab in the demo.
10. **Architecture Repository governance** — every override / page save is
    versioned and audited; `GET /api/repository/.../versions`, revert, and
    `GET /api/repository/audit` (RBAC-gated). Postgres-backed when `DATABASE_URL`
    is set (`src/repository/migrations`), in-memory otherwise.
11. **Two-layer model (consumer baseline + developer workspace)** —
    `GET /api/workspace/catalog?view=consumer|developer`. The **consumer** view is
    an immutable, deployed baseline. The **developer** workspace (role `editor`+)
    layers add/override and **hard-delete** on top without touching the baseline;
    `POST /api/workspace/publish` (admin) promotes the workspace into a new
    immutable baseline; `reset` discards. All versioned + audited.

## Production path

The components ship with hand-written modern CSS so the repo builds with zero UI
toolchain. The recommended production design system is **shadcn/ui + Radix +
Tailwind** (see ARCHITECTURE.md §5) — the components are structured so the swap is
mechanical. Real deployment also replaces the mock provider with `pg`, moves the
override layer and page definitions into their own tables, and derives the RBAC
role from a verified JWT instead of the `x-role` header.
