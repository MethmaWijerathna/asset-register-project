---
name: Asset Register Project
type: architecture-spine
purpose: build-substrate
altitude: initiative
paradigm: modular monolith
scope: Customer-facing Asset Register across all first-release capabilities
status: final
created: 2026-09-13
updated: 2026-09-13
binds: [FR-1–FR-28, SM-1, SM-2]
sources:
  - ../../prds/prd-Asset Register Project-2026-09-13/prd.md
  - ../../prds/prd-Asset Register Project-2026-09-13/addendum.md
  - ../../ux-designs/ux-Asset Register Project-2026-09-13/EXPERIENCE.md
  - ../../../implementation-artifacts/spec-asset-lifecycle.md
  - ../../../../package.json
  - https://nodejs.org/en/blog/release
  - https://www.postgresql.org/docs/17/release-17-11.html
companions: []
---

# Architecture Spine — Asset Register Project

## Design Paradigm

**Modular monolith:** retain the React web app; one Node.js API and a worker from the same codebase own Company operations. Feature modules expose commands and queries, not their tables. A shared Instance catalog routes authenticated requests to one Company database. Deploy the same application artifact locally, on AWS, or on Azure.

```mermaid
flowchart LR
  Browser[React browser] --> API[Modular API]
  API --> Identity[Identity adapter]
  API --> Catalog[(Instance catalog)]
  Catalog --> Routing[Verified Instance routing]
  Routing --> Company[(Company PostgreSQL database)]
  API --> Modules[Feature commands and queries]
  Modules --> Company
  Worker[Worker from same codebase] --> Modules
  Worker --> Company
```

## Invariants & Rules

### AD-1 — One Company, one operational database [ADOPTED]

- **Binds:** All capabilities; Instance isolation.
- **Prevents:** Cross-Company joins, exports, imports, or connector reads through a shared operational schema.
- **Rule:** Each Company has one PostgreSQL database for operational records. A small shared catalog holds only Instance ID, lifecycle, database locator, and identity binding. The API resolves the database from a verified session and catalog entry; client input never selects a database. No cross-Company operational query or transaction exists.

### AD-2 — API-owned modular monolith [ADOPTED]

- **Binds:** FR-1–FR-28; existing React prototype.
- **Prevents:** Browser-authoritative localStorage writes, direct database access, or separate feature services with incompatible contracts.
- **Rule:** React calls one versioned Node.js API. Each server feature module owns the records in the ownership table below and exposes commands/queries or read models; cross-module writes go through owner commands. Reporting and imports never become second writers of source records. Browser-local lifecycle code may guide the UI, but only the API authorizes and commits product state.

### AD-3 — Identity and authorization boundary [ADOPTED]

- **Binds:** FR-9–FR-14, FR-21–FR-22, FR-26–FR-28; all Company data.
- **Prevents:** UI-only route checks, provider roles, or caller-supplied Instance IDs granting access.
- **Rule:** Local installations run an offline-capable local identity service; cloud installations use a hosted identity provider. Both satisfy one OIDC identity adapter: verify issuer, audience, signature, state, nonce, and PKCE exchange, then bind subject to exactly one catalog Instance and one active Company member. A verified identity already bound to an Instance in that catalog cannot join another. The API checks Company permissions and subject ownership on every command and read, including export and MCP. Browser sessions use rotated, secure HttpOnly cookies and CSRF protection for mutations; credentials and bearer tokens never enter localStorage.

### AD-4 — Company provisioning and recovery

- **Binds:** FR-26–FR-27; admin self-signup, invitations, offboarding.
- **Prevents:** Half-created Instances, replayed invitations, and loss of the final administrator.
- **Rule:** Signup provisions catalog entry, Company database, identity binding, and first verified admin through an idempotent pending→active workflow with explicit failed/retry state. Invitations are single-use, expiring, identity- and Instance-bound. Every access or sign-in change preserves an active verified admin recovery path. Offboarding closes only after Company sessions are revoked, all custody is resolved, and any external-IdP removal handoff is recorded.

### AD-5 — One authoritative transaction per business command

- **Binds:** FR-1–FR-9, FR-11–FR-14, FR-17, FR-24–FR-25; data integrity.
- **Prevents:** Asset status, custody, service, approval, dashboard, and audit histories disagreeing after partial saves.
- **Rule:** Commands commit affected records and their audit/outbox record in one Company database transaction. Database constraints allow at most one active Assignment and one open Maintenance record per Asset, and one decision per approval task. The Asset module owns one effective-status projection used by detail, lists, filters, dashboard, and reports: open service → under_maintenance; else active custody → assigned; else stored available/damaged/lost_stolen/retired disposition. Disallow custody on non-available disposition and terminal lost/retired state with active custody or service. Returning during service leaves under_maintenance; completing service restores assigned when custody remains, otherwise available. Use stable record IDs and explicit transition commands.

### AD-6 — Workflow and custody completion

- **Binds:** FR-8–FR-14; approval editing and two-sided handover.
- **Prevents:** Different modules treating approval as fulfillment or erasing decisions when a workflow changes.
- **Rule:** A Company-defined ordered workflow assigns exactly one eligible approver to each stable step ID; reject a configuration with an unassignable required step. Preview its effect on pending requests before saving. Editing it versions the definition and rebases those requests: completed decisions stay credited only where step ID and approver rule still match, changed steps require new decisions, removed steps cease to block, and all old decisions remain auditable. A decision against a superseded task version cannot commit. Approval alone leaves fulfillment open. Request fulfillment and onboarding require authenticated staff and employee confirmation on the resolved Asset before one active Assignment is created; a disputed handover stays open. Direct Asset assignment is a separate authorized, audited custody command and does not fulfill an open request or onboarding item.

### AD-7 — Imports and external observations

- **Binds:** FR-21–FR-23, FR-28; integrations.
- **Prevents:** Silent overwrite, duplicate retries, and MDM data changing custody without staff review.
- **Rule:** Import stages a preview and requires explicit choices for existing keys before writes. Duplicate asset tags or employee IDs within a file fail validation until corrected; field-level Company permissions apply to imported updates. Commit valid rows independently with durable row receipts; retry by stable import/row key. MDM connectors write observations to a separate reconciliation area and never mutate Asset custody or lifecycle automatically. MCP exposes approved read-only queries through AD-3; a disabled connector blocks new reads/sync immediately.

### AD-8 — Portable operations

- **Binds:** All capabilities; local/AWS/Azure deployment and low-cost constraint.
- **Prevents:** Cloud-specific business logic, lost background work, and untested Company recovery.
- **Rule:** Run stateless web/API containers and a worker from the same codebase; PostgreSQL holds Company data, audit, durable jobs/outbox, and the catalog. A worker resolves each queued job's verified Instance ID through the catalog and never accepts a payload-supplied database locator. Local deployment uses local PostgreSQL; cloud deployments may pool Company databases on managed PostgreSQL. Apply versioned migrations per Company, cap connection pools, monitor routing/job failures, and test per-Company logical backup and restore; server-level backups alone do not satisfy per-Company recovery. Core local sign-in and records remain operable without external connectivity.

### AD-9 — Exclusive Asset claim before handover

- **Binds:** FR-5, FR-8, FR-10–FR-14; available inventory and fulfillment.
- **Prevents:** Two pending handovers or a direct assignment promising the same Asset before either employee confirms.
- **Rule:** Proposing a request or onboarding handover obtains one active Asset claim through the Asset/custody owner in the Company transaction; a database constraint makes claims exclusive. Available-inventory queries exclude claimed Assets. Direct assignment and service commands honor active claims. Release or replace a claim through audited commands on cancellation, replacement, or expiry. Final confirmation rechecks the claim and Asset state, creates the Assignment, releases the claim, and closes the item in one transaction; a failed check leaves the item open for staff resolution.

## Record Ownership

| Owner module | Sole writer of |
| --- | --- |
| Asset/custody | Asset, Assignment, Maintenance, Warranty, Asset claim; effective Asset status |
| People | Employee, onboarding case, offboarding case |
| Requests | Asset request, workflow definition, Approval task/decision, handover |
| Procurement/organization | Supplier/contact, Purchase order, Department, Location |
| Administration | Company membership, role/permission, invitation |
| Import | Staged file, conflict choice, row receipt; source-record updates call owner commands |
| Integrations | Connector grant/configuration, MDM observation/reconciliation state |
| Platform | Instance catalog, session binding, append-only Audit, outbox/job infrastructure |
| Reporting | Read models and exports only; no source-record writes |

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| Identity and URLs | Stable UUID primary keys; human asset tags and employee IDs are Company-unique display keys. `/api/v1` routes use resource IDs and server-resolved Instance context; no Instance switcher. |
| Time | Store instants in UTC; store warranty dates as calendar dates, compute days remaining in the Company's configured timezone at read time. |
| Mutations and failures | Business commands accept idempotency keys where retries could duplicate work; stale-version conflicts and validation errors return stable codes, field details, and whether a commit occurred. |
| Audit and secrets | Committed commands include their audit entry in the same transaction; attributable denied/failed attempts use a separate audit write. Record actor, Instance, subject, outcome, before/after reference, and UTC time without secrets. Encrypt connector grants at rest; never place credentials in audit, CSV, logs, or browser storage. |
| Reads | Dashboard cards, filtered lists, reports, and CSV export share Company-scoped query definitions and permission checks. |

## Stack

| Name | Version |
| --- | --- |
| React (existing web app) | 18.3.1 |
| Vite (existing build) | 5.4.10 |
| Node.js (API/build target) | 24.21.0 LTS |
| PostgreSQL (catalog and Company databases) | 17.11 |

## Structural Seed

```text
src/                    React web app; existing lifecycle slice remains during migration
server/
  app/                  HTTP entry, identity/session, Instance routing, permission enforcement
  modules/              Asset/custody, people, requests, procurement, reporting/import, administration, integrations
  platform/             Catalog, Company DB, migrations, audit/outbox, jobs, storage, connector adapters
  worker/               Import, sync, notification, and cleanup consumers from same modules
deploy/                 Local and cloud deployment manifests/configuration
```

```mermaid
flowchart TB
  subgraph Local[Local installation]
    LocalWeb[Web/API and worker] --> LocalPG[(PostgreSQL)]
    LocalWeb --> LocalId[Local identity service]
  end
  subgraph Cloud[AWS or Azure]
    CloudWeb[Web/API and worker] --> CloudPG[(Managed PostgreSQL)]
    CloudWeb --> HostedId[Hosted identity provider]
  end
  LocalWeb -.->|optional sync| External[Entra / Intune / Jamf]
  CloudWeb -.->|opt-in sync| External
```

## Capability → Architecture Map

| Capability | Lives in | Governed by |
| --- | --- | --- |
| Assets, Employees, Assignments, Maintenance, Warranties | Asset/custody and people modules | AD-1, AD-2, AD-5, AD-9 |
| Onboarding and offboarding | People/workflow modules | AD-3–AD-6, AD-9 |
| Requests, approval center, handover | Request/workflow module | AD-3, AD-5, AD-6, AD-9 |
| Suppliers, purchase orders, departments, locations | Procurement and organization modules | AD-1, AD-2, AD-5 |
| Dashboard, reports, CSV | Reporting/query module | AD-1–AD-3, AD-5, read convention |
| Import/export and templates | Import worker and reporting | AD-3, AD-7, AD-8 |
| Audit | Company transaction and audit query | AD-3, AD-5 |
| Admin, roles, invitations, authentication | Catalog, identity adapter, administration | AD-1, AD-3, AD-4 |
| Entra/OIDC, Intune, Jamf, MCP | Identity and connector adapters | AD-3, AD-7, AD-8 |

## Deferred

- Hosted identity vendor, local identity implementation, federation and recovery mechanics: choose at the start of the authentication build story, before provider integration is committed; preserve AD-3/AD-4 and the PRD's verified recovery path.
- Upgrade the workspace runtime from Node.js 20.14.0 to the Node.js 24 target and pin it in development/CI before the server-foundation story.
- API framework, schema/migration library, exact endpoint and event payloads: choose in the server-foundation story before parallel feature modules implement AD-1–AD-8.
- File storage and Excel parser: choose in import stories; preview, row atomicity, and idempotency remain binding.
- AWS/Azure service mapping, region placement and identity-data residency: choose before production deployment; no vendor-specific domain code.
- Connector consent scopes, secret store, sync cadence, and MCP transport: choose in integration stories; no connector is active without Company authorization.
- Browser-local prototype data migration: inspect whether any real customer records exist before migration stories. If so, map existing IDs and legacy name-based links, preserve original records/backups and history, and surface ambiguous links for human repair; never silently discard or guess.
- Asset deletion semantics: confirm the PRD assumption before deletion stories; until then block hard deletion when linked history exists and use retirement.
