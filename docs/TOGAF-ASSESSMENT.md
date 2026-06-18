# TOGAF Alignment Assessment — Metadata-Driven UI Platform

**Date:** 2026-06-15 · **Standard:** TOGAF 10 (The Open Group Architecture Framework) ·
**Subject:** the `platform/` product (PostgreSQL + NestJS + React).

> **Framing — read this first.** A software product does not "pass" or "become
> TOGAF-certified." TOGAF is a *method and framework an enterprise uses to develop
> and govern its architecture*. So the honest question is twofold:
>
> 1. **As an artifact inside a TOGAF estate** — does our product behave like a
>    well-formed *Solution Building Block (SBB)* that an enterprise architect can
>    place in their landscape under governance? **Largely yes.**
> 2. **As a tool** — does it *accelerate* the TOGAF Architecture Development Method
>    (ADM), especially the Data and Application Architecture phases? **Yes, that is
>    essentially what it does.**
>
> This document scores both, and is explicit about the **gaps** that must close
> before the product is "enterprise-ready under TOGAF governance."

---

## 1. Mapping to the four TOGAF architecture domains (BDAT)

| Domain | What TOGAF expects | What the product provides | Verdict |
|---|---|---|---|
| **Business** | Capabilities, value streams, org, business services, roles | Role model (`admin/editor/viewer`) and per-source capabilities approximate *business services + actors*. **No** capability map, value stream, or org model. | ⚠️ Partial — actor/role only |
| **Data (Information)** | Data entities, a logical/physical data model, a **Data Architecture catalog**, data lineage & classification | The **metadata catalog** (`DataSource[]` with fields, types, PK/FK relations) *is* a machine-readable Data Architecture catalog, auto-derived by introspection. Missing: data classification (PII/PCI), lineage, retention. | ✅ Strong (with classification gap) |
| **Application** | Application components, interfaces, an **Application/Interface catalog**, reuse | The **component registry** maps Architecture Building Blocks (metadata) → Solution Building Blocks (React components). The generic Data Gateway is a single, catalogued application service. | ✅ Strong |
| **Technology** | Platform services, standards, an open-standards posture | 100% **open-source** stack (verified, §4), REST over HTTP/JSON, JWT-ready auth. Missing: deployment/HA topology, observability. | ✅ Good (with ops gap) |

**Key alignment:** TOGAF's *Content Framework* says architecture work products are
**catalogs, matrices, and diagrams**. Our platform's whole premise — introspect a
database into a persisted, override-able **catalog** of building blocks — is
structurally the same idea, automated. That is why it slots naturally into a
TOGAF estate rather than fighting it.

---

## 2. The ABB → SBB realization (the strongest TOGAF fit)

TOGAF's core reuse mechanism is realizing abstract **Architecture Building Blocks**
into concrete **Solution Building Blocks**. The product implements this literally:

```
Architecture Building Block            Solution Building Block
(technology-neutral metadata)    →     (concrete, deployable component)
─────────────────────────────         ─────────────────────────────────
DataSource "public.products"     →     <DataGrid/> bound + fetching
Field price : money              →     <CurrencyInput/> + formatter
Procedure recalc_loyalty         →     <ProcedureRunner/>
PageDefinition (JSON)            →      <Renderer/> mounting a live page
```

The **Designer** is, in TOGAF terms, a tool for *composing SBBs from a governed
catalog of ABBs* — exactly the reuse-and-standardization outcome the framework
promotes. The exported `PageDefinition` is a portable, reviewable architecture
artifact.

---

## 3. Mapping to the ADM (Architecture Development Method)

| ADM Phase | Product support |
|---|---|
| **Preliminary** | Establishes a metamodel (`shared/metadata.ts`) — the platform's own architecture content metamodel. ✅ |
| **A. Vision** | n/a (an enterprise activity, not a tool feature). |
| **B. Business Architecture** | Weak — only role/capability actors. ⚠️ |
| **C. Data Architecture** | **Automated** — introspection produces the data catalog + relations. ✅✅ |
| **C. Application Architecture** | **Automated** — component registry + Data Gateway as catalogued services. ✅✅ |
| **D. Technology Architecture** | Open-source standards baseline; needs deployment view. ✅/⚠️ |
| **E. Opportunities & Solutions** | The Designer turns catalog entries into solution candidates rapidly. ✅ |
| **F. Migration Planning** | Override layer + versioned catalog refresh support incremental adoption. ⚠️ (needs real versioning) |
| **G. Implementation Governance** | RBAC + capability allow-listing + a single audited gateway = governance hooks. Needs audit logging + a compliance gate. ⚠️ |
| **H. Architecture Change Management** | Re-introspection detects schema drift; overrides survive it. Needs change tickets / approval workflow. ⚠️ |
| **Requirements Management** (center) | Not modeled. ❌ |

**Net:** the product is **purpose-built to compress ADM Phases C and E**, with
credible hooks for D, F, G, H, and a deliberate gap at A/B and Requirements.

---

## 4. Open-source / open-standards compliance (TOGAF Technology principle)

TOGAF's common architecture principles include *"Control Technical Diversity"* and
favouring **open standards**. Verified state of the product:

- **605 transitive dependencies scanned — all permissive OSI licenses** (MIT 522,
  ISC 41, BSD 23, Apache-2.0 13; remainder CC-BY-4.0 data, 0BSD, MIT-0).
- **Zero copyleft (GPL/LGPL/AGPL), zero proprietary, zero unknown.**
- Core stack: PostgreSQL (PostgreSQL License), NestJS/React/Vite (MIT),
  TypeScript (Apache-2.0).
- Open interface standard: REST/JSON over HTTP; auth via standard JWT bearer (target).

➡️ **Satisfies the open-source mandate.** Recommended hardening: publish an
**OpenAPI 3.1** spec for the Data Gateway (open interface contract) and add an
SBOM (CycloneDX) to the build for supply-chain governance.

---

## 5. Compliance scorecard

| TOGAF concern | Status | Evidence / Gap |
|---|---|---|
| Data Architecture catalog | 🟢 Met | Auto-introspected `DataSource[]` |
| Application/Interface catalog | 🟢 Met | Component registry + Data Gateway |
| ABB → SBB reuse | 🟢 Met | Metadata → components, Designer |
| Architecture metamodel | 🟢 Met | `shared/metadata.ts` |
| Open-standards / open source | 🟢 Met | 605 deps permissive; REST/JSON |
| Security governance (authZ) | 🟡 Partial | RBAC works; `x-role` header must become verified **JWT + OIDC** |
| Architecture Repository (persistence) | 🟢 Met | Versioned repository with Postgres adapter (`DATABASE_URL`) + in-memory default; history + revert |
| Audit & traceability | 🟢 Met | Append-only audit log of all data mutations, exec, override/page/workspace changes; RBAC-gated `GET /api/repository/audit` |
| Two-layer baseline/workspace (immutable consumer + developer overlay) | 🟢 Met | `view=consumer\|developer`; workspace add/override/hard-delete; admin **publish** promotes to a new immutable baseline; versioned + audited |
| Data classification & privacy | 🔴 Gap | No PII/PCI tagging, masking, or row/column security |
| Business Architecture | 🔴 Gap | No capability map / value streams |
| Requirements Management | 🔴 Gap | Not modeled |
| Observability / NFRs (HA, scale) | 🔴 Gap | No metrics/logs/traces, no deployment topology |
| Architecture governance workflow | 🟡 Partial | Versioning, revert, audit, and publish/promote exist; still need a formal approval/change-control board step |

**Overall:** **Conditionally aligned.** The product is a *well-formed, governable
SBB and an ADM accelerator for the Data & Application domains*, built on a
compliant open-source/open-standards base. It is **not yet** an enterprise-ready,
fully-governed platform until the 🟡/🔴 items close.

---

## 6. Remediation roadmap to "enterprise-ready under TOGAF"

**Now (governance & security foundation)**
1. Replace `x-role` with **JWT + OIDC** (Keycloak — open source); keep RBAC guard.
2. **Persist the Architecture Repository**: move catalog overrides + page
   definitions into Postgres with **version history** (realizes Phase H change mgmt).
3. **Audit log** every data-gateway operation and catalog change (Phase G).

**Next (data governance & contracts)**
4. Add **data classification** metadata (PII/PCI/public) per field, with masking
   and row/column-level security in the gateway.
5. Publish **OpenAPI 3.1** + generate an **SBOM (CycloneDX)** in CI.
6. Add **observability** (OpenTelemetry — open source): metrics, logs, traces.

**Later (full EA coverage)**
7. Add a lightweight **Business Architecture** layer: capability catalog + mapping
   from capabilities → data sources → UI pages (completes the BDAT traceability
   matrix TOGAF prizes).
8. **Governance workflow**: catalog/page changes go through review + approval,
   exported as architecture artifacts.

---

## 7. One-paragraph answer for the steering committee

> The platform is built entirely on permissive open-source software (605
> dependencies, all MIT/BSD/Apache/ISC — no copyleft, no proprietary) and open
> standards (PostgreSQL, REST/JSON, JWT-ready), satisfying TOGAF's open-standards
> and controlled-diversity principles. Architecturally it is a strong fit for the
> **Data** and **Application** domains: its introspected metadata catalog is a
> living Data Architecture catalog, and its component registry implements TOGAF's
> ABB→SBB reuse pattern, with the Designer composing governed building blocks into
> portable PageDefinition artifacts. It is therefore suitable as a **governed
> Solution Building Block and an ADM Phase C/E accelerator today**. To be a
> fully enterprise-ready, TOGAF-governed platform it must still add JWT/OIDC
> identity, a persisted & versioned Architecture Repository, audit logging, data
> classification/row-level security, observability, and a Business Architecture
> layer — all achievable with open-source components (Keycloak, OpenTelemetry).
