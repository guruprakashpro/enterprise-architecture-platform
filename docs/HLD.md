# High-Level Design (HLD) — Metadata-Driven UI Component Platform

**Status:** as-built · **Date:** 2026-06-17 · **Audience:** architects, tech leads, reviewers
**Companion docs:** [LLD.md](LLD.md) · [TOGAF-ASSESSMENT.md](TOGAF-ASSESSMENT.md) · [../DEPLOYMENT.md](../DEPLOYMENT.md)

---

## 1. Purpose

A low-code platform that **introspects a PostgreSQL database** (tables + stored
procedures/functions) into a governed **metadata catalog**, then renders
**plug-and-play UI components** (DataGrid, Form, DetailView, ProcedureRunner, KPI)
that developers compose into pages — with a **two-layer model**: an immutable
consumer baseline and a mutable developer workspace.

## 2. System context (C4 level 1)

```
        ┌──────────────┐     HTTP/JSON      ┌─────────────────────┐
        │  Developer   │ ─────────────────▶ │                     │
        │  / Consumer  │ ◀───────────────── │   Platform System    │
        └──────────────┘                    │  (backend + web UI) │
                                            └──────────┬──────────┘
                                                       │ SQL (introspection + data)
                                                       ▼
                                            ┌─────────────────────┐
                                            │     PostgreSQL       │
                                            │ tables · procedures  │
                                            └─────────────────────┘
   Identity (target): OIDC provider (Keycloak)  ·  Telemetry (target): OpenTelemetry
```

- **Consumer** uses pages built on the **immutable baseline**.
- **Developer** customizes via a **workspace overlay**, then an **admin publishes**
  it into a new baseline.

## 3. Container view (C4 level 2)

```
┌──────────────────────────── Web (React + Vite, TypeScript) ───────────────────────────┐
│  @platform/ui component library   ·   Designer (page builder)   ·   Renderer            │
│  DataClient abstraction → HttpDataClient | InMemoryDataClient                            │
└───────────────────────────────────────────┬─────────────────────────────────────────────┘
                                             │ REST/JSON  (x-role header → JWT target)
┌───────────────────────────────────────────▼─────────────────────────────────────────────┐
│                              Backend API (NestJS, TypeScript)                             │
│                                                                                          │
│  IntrospectionModule ─▶ CatalogModule ─▶ DataModule (Data Gateway, Exec)                  │
│        │                     │                  │                                         │
│        │                     ▼                  ▼                                         │
│        │             WorkspaceModule    RepositoryModule (Architecture Repository)        │
│        │             (2-layer surface)  versioned overrides/pages + audit log             │
│        ▼                                         │                                         │
│   pg / mock provider                     RepositoryStore port                              │
│                                          ├─ InMemoryRepositoryStore (default)              │
│                                          └─ PgRepositoryStore (DATABASE_URL)               │
└───────────────────────────────────────────┬─────────────────────────────────────────────┘
                                             ▼
                                        PostgreSQL
```

Shared contract: **`@platform/shared`** (metadata types + type-mapping) is imported
by both web and backend, so a source introspected on the server renders on the
client with zero glue code.

## 4. Key architectural decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | **Metadata-driven**, not code-gen per table | One catalog + generic components → no N× generated files to maintain |
| 2 | **Single Data Gateway** for all CRUD/exec | One audited, allow-listed, parameterized path; security reviewed once |
| 3 | **Storage port** for the repository | In-memory for dev/test; Postgres adapter for prod — no code change above |
| 4 | **Two-layer** (base immutable / workspace mutable) | Safe consumer deployments + free developer experimentation; publish to promote |
| 5 | **100% open-source / open-standards** | TOGAF "control technical diversity"; no license risk (605 deps, all permissive) |
| 6 | **TypeScript end-to-end**, shared types | Compile-time safety across the wire |

## 5. Major flows (summary; details in LLD §6)

1. **Introspect → Catalog:** read schema → normalize to `DataSource[]` → merge
   override layer → effective catalog.
2. **Render a page:** `Renderer` reads a `PageDefinition` → mounts components from
   the registry → each self-fetches via the `DataClient`.
3. **Data access:** component → Data Gateway → capability + field allow-list check →
   parameterized query → audit event.
4. **Two-layer publish:** developer edits workspace → admin `publish` → workspace
   merged into a new immutable baseline version.

## 6. Technology stack

| Layer | Tech | License |
|---|---|---|
| Database | PostgreSQL 14+ | PostgreSQL License |
| Backend | Node.js 18+, NestJS 10, `pg` | MIT |
| Frontend | React 18, Vite 5, TypeScript 5 | MIT / Apache-2.0 |
| Tests | Jest, Vitest, Testing Library, Supertest | MIT |
| Identity (target) | Keycloak (OIDC) | Apache-2.0 |
| Telemetry (target) | OpenTelemetry | Apache-2.0 |

## 7. Non-functional requirements

| Concern | Position |
|---|---|
| **Security** | RBAC (`viewer/editor/admin`); per-source capabilities; field allow-list; parameterized queries. Target: JWT+OIDC, row/column security, data classification. |
| **Auditability** | Append-only audit log of every mutation/exec/governance change. |
| **Scalability** | Stateless API → horizontal scale behind a load balancer; Postgres is the state. Repository content is config-scale (cached). |
| **Availability** | Multiple API replicas; Postgres HA (managed/replicated). |
| **Performance** | Catalog cached; pagination capped (≤200 rows); single round-trip reads. |
| **Portability** | Runs on Windows, macOS, Linux; containerizable. See DEPLOYMENT.md. |
| **Observability** | Target: OpenTelemetry traces/metrics/logs. |

## 8. Deployment topology (target production)

```
        Internet
           │  HTTPS
     ┌─────▼──────┐
     │  Reverse   │  (Nginx / Traefik — open source)
     │  proxy     │
     └──┬──────┬──┘
        │      │
   static│     │/api
  (web)  │     ▼
   ┌─────▼─┐  ┌──────────────┐   ┌──────────────┐
   │ Web   │  │ Backend API  │ × N replicas      │
   │ (CDN/ │  │ (NestJS)     │──▶│ PostgreSQL    │ (primary + replica)
   │ static)│ └──────────────┘   └──────────────┘
   └───────┘        │
                    ▼
              Keycloak (OIDC)
```

Dev/POC topology collapses to two processes (`backend` on :3001, `web` on :5173)
with the in-memory repository and the mock data provider — no database required.

## 9. TOGAF alignment (summary)

Strong fit for the **Data** and **Application** architecture domains; the catalog is
a living Data Architecture catalog and the component registry realizes the
**ABB→SBB** reuse pattern. Governance (versioning, revert, audit, publish) and the
two-layer baseline are in place. Open gaps: JWT/OIDC, data classification,
Business Architecture, observability. Full analysis in
[TOGAF-ASSESSMENT.md](TOGAF-ASSESSMENT.md).
