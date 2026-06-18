# Metadata-Driven UI Component Platform — Architecture

> A low-code platform that introspects a **PostgreSQL** database (tables + stored
> procedures/functions), produces a **metadata catalog**, and lets developers
> **plug-and-play** modern, auto-generated UI components onto web pages.

**Stack decision:** PostgreSQL · Node.js + NestJS (backend) · React + TypeScript (frontend).

---

## 1. The core idea in one paragraph

You point the platform at a Postgres database. It reads the schema — tables,
columns, types, primary/foreign keys, constraints — and the stored
procedures/functions with their parameters and return shapes. From this it builds
a **metadata catalog**: a normalized JSON description of every queryable "data
source." A **component registry** maps each data source to one or more UI
components (DataGrid, Form, DetailView, Chart…). In a visual **Designer**, a
developer selects a table or procedure, picks a component, and drops it on a page
— the component is fully wired (fetch, paginate, filter, submit) with zero
hand-written SQL or API code. That is the "plug-and-play" promise.

---

## 2. System overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                          PostgreSQL                                   │
│   tables · views · functions/procedures · constraints · FKs           │
└───────────────▲──────────────────────────────────────────┬───────────┘
                │ information_schema / pg_catalog           │ data queries
                │ (introspection, read-only)                │ (CRUD + exec)
┌───────────────┴───────────────────────────────────────────▼──────────┐
│                     NestJS Backend (TypeScript)                       │
│                                                                       │
│  ┌────────────────┐  ┌───────────────┐  ┌──────────────────────────┐  │
│  │ Introspection  │  │  Metadata     │  │  Data Gateway            │  │
│  │ Service        │─▶│  Catalog      │◀─│  (generic CRUD + RPC)    │  │
│  │ (schema reader)│  │  (persisted)  │  │  build queries from meta │  │
│  └────────────────┘  └───────┬───────┘  └──────────────────────────┘  │
│                              │                                        │
│  ┌────────────────┐  ┌───────▼───────┐  ┌──────────────────────────┐  │
│  │ Auth / RBAC    │  │  Page/Layout  │  │  Validation (Zod/DTO)    │  │
│  │ (JWT, guards)  │  │  Definitions  │  │  generated from metadata │  │
│  └────────────────┘  └───────────────┘  └──────────────────────────┘  │
└───────────────▲───────────────────────────────────▲───────────────────┘
                │ REST/GraphQL + typed client        │
┌───────────────┴────────────────────────────────────┴──────────────────┐
│                  React Frontend (TypeScript, Vite)                     │
│                                                                        │
│  ┌──────────────────┐   ┌──────────────────────────────────────────┐  │
│  │  Designer (admin)│   │  Component Library  (@platform/ui)        │  │
│  │  pick source +   │   │  DataGrid · Form · DetailView · Chart ·   │  │
│  │  component, drop │   │  Lookup/Select · KPI · ProcedureRunner    │  │
│  │  onto a page     │   │  — each driven purely by metadata props   │  │
│  └──────────────────┘   └──────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────────────────┐ │
│  │  Renderer — reads a Page Definition (JSON) and mounts components  │ │
│  └──────────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. The metadata model (the heart of the system)

Everything keys off a normalized descriptor. A simplified shape:

```ts
// A "data source" is either a table/view or a procedure/function.
interface DataSource {
  id: string;                 // stable slug, e.g. "public.customers"
  kind: 'table' | 'view' | 'procedure' | 'function';
  schema: string;             // "public"
  name: string;               // "customers"
  label: string;              // humanized "Customers"
  capabilities: {             // what the Data Gateway will allow
    read: boolean;
    create: boolean;
    update: boolean;
    delete: boolean;
    execute: boolean;         // procedures/functions
  };
  primaryKey: string[];       // ["id"]
  fields: Field[];            // columns OR proc result columns
  params?: Param[];           // procedure/function input params
  relations: Relation[];      // FK-derived (belongsTo / hasMany)
}

interface Field {
  name: string;
  label: string;
  dbType: string;             // "varchar", "int4", "timestamptz", "numeric"
  uiType: UiType;             // mapped: text | number | date | bool | enum | json | money | fk-ref
  nullable: boolean;
  isPrimaryKey: boolean;
  isGenerated: boolean;       // identity / default — hide on create form
  maxLength?: number;
  enumValues?: string[];      // from CHECK or enum type
  references?: { source: string; field: string }; // FK target
  defaultComponent: string;   // registry key, overridable
}
```

**Type mapping** (`dbType → uiType → default component`) is a single source of
truth table. Example: `numeric(12,2)` named `*price|amount|cost*` → `money` →
`CurrencyInput`; `timestamptz` → `date` → `DateTimePicker`; FK column → `fk-ref`
→ `LookupSelect` that queries the referenced table.

This catalog is **generated** by introspection but **persisted and overridable**
— a developer can rename a label, hide a column, change the default component, or
pin a custom validator, and those overrides survive re-introspection (stored as a
diff layer keyed by `source.field`).

---

## 4. Backend (NestJS) — modules

| Module | Responsibility |
|---|---|
| **IntrospectionModule** | Reads `information_schema.columns`, `table_constraints`, `key_column_usage`, `pg_proc`/`pg_get_function_arguments` for procedure signatures. Produces raw schema, hands to catalog builder. Runs on demand (admin clicks "Sync") and can be scheduled. |
| **CatalogModule** | Stores the normalized `DataSource[]` + the developer override layer. Merges them into the "effective metadata" the frontend consumes. Versioned so schema drift is visible. |
| **DataGatewayModule** | The generic runtime. Given `sourceId` + operation, it **builds parameterized SQL** from metadata: `SELECT` with pagination/sort/filter for tables, `INSERT/UPDATE/DELETE` for mutations, `SELECT * FROM fn(:args)` / `CALL proc(:args)` for routines. **Always parameterized — never string-concatenated.** |
| **AuthModule** | JWT auth, role-based guards. Per-source and per-operation permissions (e.g. role `viewer` gets `read` only). |
| **PageModule** | CRUD for Page Definitions (the JSON layouts the Designer produces). |
| **ValidationLayer** | Builds DTO/Zod schemas from field metadata (required, maxLength, type, enum) so writes are validated before hitting the DB. |

### Why a Data Gateway instead of generating REST endpoints per table?
One generic, well-audited query builder is far safer and more maintainable than
N hand- or code-generated controllers. Security review happens in one place.
Endpoints look like:

```
GET    /api/data/:sourceId            ?page=&pageSize=&sort=&filter=
POST   /api/data/:sourceId            (create)
PATCH  /api/data/:sourceId/:pk        (update)
DELETE /api/data/:sourceId/:pk        (delete)
POST   /api/exec/:sourceId            (run procedure/function with params)
GET    /api/catalog                   (effective metadata for the frontend)
```

---

## 5. Frontend — the plug-and-play layer

### Component library (`@platform/ui`)
Each component takes a `source` (metadata) + `config` and is **self-fetching** via
a typed data client. Built on a modern headless foundation so they look polished
and stay accessible:

- **DataGrid** — sorting, filtering, pagination, inline edit, row actions. (TanStack Table + TanStack Query.)
- **Form** — auto-laid-out from fields; respects required/enum/maxLength; create & edit modes. (React Hook Form + Zod resolver generated from metadata.)
- **DetailView** — read-only record display, follows relations.
- **LookupSelect** — FK picker that searches the referenced table.
- **ProcedureRunner** — renders an input form from a proc's params, runs it, renders the result set in a grid.
- **Chart / KPI** — bind a numeric aggregate to a visualization.

**Design system:** shadcn/ui + Radix primitives + Tailwind CSS — the current
industry-standard combo for accessible, themeable, "modern" components you fully
own (no black-box library lock-in). Dark mode and theming come for free.

### Designer (admin app)
Drag a data source from a catalog tree → choose a component → it lands on a
canvas. Config panel exposes the few things worth tuning (visible columns, page
size, default sort). Output is a **Page Definition** JSON:

```jsonc
{
  "route": "/customers",
  "title": "Customers",
  "blocks": [
    { "component": "DataGrid", "sourceId": "public.customers",
      "config": { "columns": ["name","email","created_at"], "pageSize": 25 } },
    { "component": "ProcedureRunner", "sourceId": "public.recalc_loyalty",
      "config": { "confirm": true } }
  ]
}
```

### Renderer
A dumb, fast component that reads a Page Definition and mounts the matching
components from the registry. This is what ships into the developer's own app —
they can either embed the Renderer + a JSON definition (true plug-and-play) or
import individual components from `@platform/ui` and wire them by hand.

---

## 6. Suggested repository layout (monorepo)

```
platform/
├─ apps/
│  ├─ api/                # NestJS backend
│  ├─ designer/           # React admin (build pages visually)
│  └─ demo/               # consumer app showing embedded Renderer
├─ packages/
│  ├─ ui/                 # @platform/ui  — the component library
│  ├─ metadata/           # shared TS types: DataSource, Field, PageDefinition
│  ├─ data-client/        # typed fetch client for the Data Gateway
│  └─ introspection/      # pure functions: raw schema → DataSource[]
├─ package.json           # pnpm workspaces / Turborepo
└─ ...
```
Tooling: **pnpm workspaces + Turborepo**, **Vite** for the React apps, **Vitest +
Playwright** for tests, **TypeScript strict** everywhere, types shared end-to-end
via `packages/metadata`.

---

## 7. Security — non-negotiable for "any table, any proc"

1. **Parameterized queries only** in the Data Gateway. No identifier or value ever
   concatenated; table/column identifiers validated against the catalog allow-list.
2. **Allow-list, not reflect-all.** A source is only queryable if it exists in the
   persisted catalog and is marked exposed — introspection ≠ exposure.
3. **Per-source, per-operation RBAC** enforced by NestJS guards, independent of the UI.
4. **Procedure execution is explicitly opt-in** per routine (some procs have side effects).
5. **Row/column-level rules** as a roadmap item (e.g. filter injected by role).

---

## 8. Build phases (incremental, each independently demoable)

| Phase | Deliverable | Demo |
|---|---|---|
| **0. Foundation** | Monorepo, shared `metadata` types, NestJS + Postgres connection | `GET /health` against a real DB |
| **1. Introspection** | `introspection` package + `/api/catalog` returns real tables | See your actual schema as JSON |
| **2. Data Gateway** | Generic CRUD with pagination/filter, parameterized | Hit `/api/data/public.<table>` |
| **3. Component lib v1** | DataGrid + Form, metadata-driven, shadcn/ui | A table renders + edits live data |
| **4. Procedures** | Proc/function introspection + ProcedureRunner | Run a stored proc from the UI |
| **5. Designer + Renderer** | Visual page builder → Page Definition → embeddable Renderer | Compose a page, embed it in `demo` |
| **6. Hardening** | RBAC, override layer, theming, schema-drift detection | Roles, custom labels, dark mode |

---

## 9. Open questions to resolve before Phase 0

1. **API protocol:** REST (simpler, shown above) vs GraphQL (richer querying, more
   setup). Recommendation: **REST** first; the metadata makes filtering expressive
   enough without GraphQL's overhead.
2. **Designer persistence:** Page Definitions in the same Postgres, or in files
   committed to the developer's repo? (Files = better Git/PR workflow.)
3. **Multi-tenancy / multiple databases:** one platform instance per DB, or a
   connection registry so one instance serves several?
4. **Auth source:** built-in users table, or integrate the developer's existing
   identity provider (OIDC)?

---

*Next step after you review: I can refine any section, then scaffold **Phase 0**
(monorepo + shared types + NestJS/Postgres connection) as the first working slice.*
