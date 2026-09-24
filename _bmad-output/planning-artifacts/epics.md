---
stepsCompleted: [step-01-validate-prerequisites, step-02-design-epics, step-03-create-stories, step-04-final-validation]
inputDocuments:
  - prds/prd-Asset Register Project-2026-09-13/prd.md
  - prds/prd-Asset Register Project-2026-09-13/addendum.md
  - architecture/architecture-Asset Register Project-2026-09-13/ARCHITECTURE-SPINE.md
  - ux-designs/ux-Asset Register Project-2026-09-13/DESIGN.md
  - ux-designs/ux-Asset Register Project-2026-09-13/EXPERIENCE.md
  - ../implementation-artifacts/spec-asset-lifecycle.md
---

# Asset Register Project - Epic Breakdown

## Overview

This document provides the complete epic and story breakdown for Asset Register Project, decomposing the approved PRD, addendum, UX design, architecture spine, and completed browser-local lifecycle spec into implementable stories. The existing lifecycle slice is a prototype baseline; customer-ready service, identity, Instance isolation, and remaining capabilities are still to build.

## Requirements Inventory

### Functional Requirements

- **FR-1 — Asset register:** Authorized staff create, view, edit, list, filter, and delete eligible Assets with tag, name, category, serial, status, condition, Department, and Supplier. Tags are unique within an Instance; linked history blocks hard deletion pending confirmation of the PRD assumption.
- **FR-2 — Asset detail:** Show the Asset's Supplier, current/past Assignments, Maintenance, and Warranties through stable linked records.
- **FR-3 — Lifecycle status:** Distinguish available, assigned, under maintenance, damaged, lost/stolen, and retired/disposed consistently in detail, filters, and counts.
- **FR-4 — Employee directory:** Authorized staff create, view, and edit Employee ID, name, email, job title, and employment status; IDs are Instance-unique and edits preserve history.
- **FR-5 — Assignment:** Assign an eligible available Asset to one Employee, record return, prevent duplicate active custody, and retain Assignment history.
- **FR-6 — Maintenance:** Open, inspect, and complete service; one active service removes the Asset from the available pool without erasing custody.
- **FR-7 — Warranty:** Link provider and valid start/end dates to an Asset; recompute remaining days and active/expiring (≤30 days)/expired status at calendar boundaries.
- **FR-8 — Onboarding:** Plan and provision Assets for a new Employee, record confirmed handover/Assignment, and close only when every item is fulfilled or cancelled with a reason.
- **FR-9 — Offboarding:** Account for every active Assignment by return or documented lost/damaged/retired exception; revoke Instance access/sessions and record external-IdP handoff before closure.
- **FR-10 — Asset requests:** Employees submit requests and view only their own request status/history in My Requests.
- **FR-11 — Approval setup:** Admins configure ordered, single-approver steps; block unassignable steps and migrate pending requests after edits while crediting decisions only when step and approver rule still match, preserving history.
- **FR-12 — Approval decisions:** Generate ordered tasks per request with role, mode, step, decision, and time; one authorized Approve/Reject decision advances or ends the request.
- **FR-13 — Approval Center:** Show an approver's pending tasks and recent decisions; block skips and duplicate decisions; allow audited admin reassignment when the approver loses eligibility.
- **FR-14 — Fulfillment:** After final approval, hold a specific available Asset for handover or wait for stock; require staff and requester confirmation before one Assignment and closure; keep disputed or unavailable handovers open for resolution.
- **FR-15 — Suppliers:** Authorized staff create, view, and edit Suppliers and inspect supplied Assets.
- **FR-16 — Supplier contacts:** Maintain multiple named contacts linked to a Supplier in a separate contact form.
- **FR-17 — Purchase orders:** Track a Supplier-linked order through ordered, partially received, received, and cancelled states; link received Assets.
- **FR-18 — Departments:** Manage Department names and reflect current names on Assets and the department report.
- **FR-19 — Locations:** Manage physical Locations referenced by Assets.
- **FR-20 — Reports:** Show Asset, Employee, request, and Supplier counts, vertical Assets-by-Department bars, and horizontal Assets-by-Supplier bars.
- **FR-21 — CSV export:** Authorized users export Asset, Employee, Supplier, request, and Purchase order datasets with correct CSV escaping; Reports count cards offer one-click export.
- **FR-22 — Import:** Preview CSV/Excel; require explicit update/skip/cancel for existing Asset tag or Employee ID, reject duplicate keys within the file, enforce field permissions and valid Instance references, commit valid rows independently, and provide durable row receipts and duplicate-safe retries.
- **FR-23 — Import templates:** Download schema-aligned sample CSV templates for Assets, Employees, and Suppliers.
- **FR-24 — Audit:** Log committed and attributable denied/failed lifecycle, request, access, import, and integration actions with actor, subject, outcome, before/after context, and time without secrets; show Audit Logs and Recent Activity.
- **FR-25 — Dashboard:** Show twelve live navigable counts (seven Asset states/total, Employees with/without Assets, active Assignments, open requests, expiring Warranties), category bar, status pie, recent requests, and activity; links preserve count filters.
- **FR-26 — Administration:** Admins manage Company settings, invitations, editable built-in/custom roles and permissions, and workflow; enforce Company scope, Employee own-data limits, and an active verified final admin/recovery path.
- **FR-27 — Authentication:** Admin self-signup provisions an Instance; verified, expiring one-use invitations bind identity and Instance; support local/federated sign-in, local password reset, protected routes, session revocation, and non-removable final admin/recovery path.
- **FR-28 — Integrations:** Admins connect/inspect/disconnect Entra/OIDC sign-in, read-only Intune/Jamf sync, and opt-in read-only MCP per Instance; show scopes and sync state, require consent, stage ambiguous MDM matches for review, and enforce per-call role/Instance access.

### NonFunctional Requirements

- **NFR-1 — Isolation:** No navigation, query, API, import/export, background job, or MCP call can disclose or mutate another Company Instance's data.
- **NFR-2 — Accuracy:** In each pilot Instance at least 98% of up to 50 sampled active physical Asset records match real identity, location, status, and holder.
- **NFR-3 — Ease of use:** At least 90% of at least 20 observed routine task attempts per pilot Instance finish without coaching; avoid hidden manual reconciliation work.
- **NFR-4 — Integrity:** Asset status, custody, maintenance, request/approval, and dashboard states agree after committed actions; duplicate Assignments, decisions, and import rows cannot arise on retry.
- **NFR-5 — Security:** Enforce server-side Company membership and permissions on every access; sessions, invitations, connectors, exports, and MCP calls remain bound to one Instance.
- **NFR-6 — Recovery:** Preserve the final active verified admin and a sign-in recovery path; revoke departing users' sessions; retain auditable decisions and custody history.
- **NFR-7 — Failure clarity:** Saves, decisions, imports, and connector operations state whether any data committed and identify safe retry or repair action; stale writes never silently overwrite newer state.
- **NFR-8 — Accessibility:** Target WCAG 2.2 AA; keyboard access, visible focus, programmatic errors, readable state labels, and chart data alternatives cover every core flow.
- **NFR-9 — Responsive use:** Desktop, tablet, and phone browsers support requests, approvals, handover, record lookup, and status; bulk editing on phone remains a product decision.
- **NFR-10 — Offline local operation:** Locally hosted installations support core sign-in and record work without internet; external connector sync may pause.
- **NFR-11 — Portability and cost:** The same application design runs locally and on AWS/Azure with low-cost pooled cloud resources; region placement remains open.
- **NFR-12 — Recoverability:** Per-Company schema migration and logical backup/restore are testable even when many Company databases share a PostgreSQL server.
- **NFR-13 — Privacy:** Do not store credentials or bearer tokens in browser localStorage; encrypt connector grants and omit secrets from audit, CSV, and logs.
- **NFR-14 — Traceability:** Committed mutations produce durable actor/time/outcome evidence; attributable denied access and failed approvals/imports/integrations remain inspectable.

### Additional Requirements

- **AR-1 (AD-1):** Build a small shared Instance catalog and one PostgreSQL operational database per Company; resolve database from verified identity, never client-selected names.
- **AR-2 (AD-2):** Keep React/Vite and add one Node.js modular API; server modules own commands and source records, while browser-local lifecycle state ceases to be authoritative.
- **AR-3 (AD-3):** Use one OIDC adapter for offline local and hosted cloud identity, with issuer/audience/signature/state/nonce/PKCE checks, HttpOnly rotated sessions, and CSRF protection.
- **AR-4 (AD-4):** Make self-signup provisioning idempotent across catalog, Company database, identity binding, and first admin; expose pending/active/failed retry states.
- **AR-5 (AD-5):** Use one Company transaction for business record, audit, and outbox writes; enforce one active Assignment and one open Maintenance record per Asset and one decision per task.
- **AR-6 (AD-5):** Implement one effective Asset-status projection with service over custody over stored disposition, shared by lists, details, dashboard, reports, and exports.
- **AR-7 (AD-6):** Version workflows using stable step IDs; preview pending-request rebasing, preserve matching step/approver decisions, and reject stale task decisions.
- **AR-8 (AD-9):** Claim an Asset exclusively at proposed handover; availability, direct Assignment, and service honor the claim; final confirmation atomically converts it to custody.
- **AR-9 (AD-7):** Stage import preview/conflicts and durable row receipts; route source writes through owner commands. Store MDM observations separately from custody.
- **AR-10 (AD-8):** Run API and worker from one codebase; durable PostgreSQL jobs/outbox route by verified Instance ID; cap connections, monitor failures, and test per-Company restore.
- **AR-11:** Upgrade development/CI from current Node.js 20.14.0 to the architecture's Node.js 24 target before the server foundation; PostgreSQL 17.11 is the database seed.
- **AR-12:** Keep hosted and local identity vendors open until the first authentication build story, then record the selection before integration work is committed; choose API framework/migration library before parallel server modules.
- **AR-13:** Inspect whether browser-local prototype records represent real customer data before migration; preserve original backups, stable links, and visible human repair for ambiguous legacy relationships.
- **AR-14:** Keep current visual shell as the functionality-phase baseline; no greenfield starter or external UI system is adopted.
- **AR-15:** Do not assume the original `UploadFile`, `ExtractDataFromUploadedFile`, `ProtectedRoute`, or platform-auth references are available integrations; select concrete services/adapters in affected stories.

### UX Design Requirements

- **UX-DR1:** Keep Company identity visible, show only authorized navigation, never offer Instance switching, and deny unauthorized deep links without exposing record metadata.
- **UX-DR2:** Implement sign-up, verification, sign-in, invitation acceptance, local forgot/reset, and return-to-permitted-deep-link flows with session-expiry recovery of ordinary unsent form text where feasible.
- **UX-DR3:** Provide a role-aware landing: permitted staff to Overview and own-work-only Employees to My Requests, subject to validation during pilot.
- **UX-DR4:** Make dashboard cards and report charts navigable to filtered lists; expose chart values as text/data and preserve filters in stable URLs.
- **UX-DR5:** Put stable ID, name, state, and explicit View/action on record rows; make Asset and Employee details linked hubs for Supplier, warranty, custody, service, and history.
- **UX-DR6:** Search only permitted records; display active filters, result count, a clear-filter action, and distinct no-records versus no-matches states.
- **UX-DR7:** Group create/edit fields, mark required fields, preserve input on validation errors, and identify duplicate Asset tags or Employee IDs.
- **UX-DR8:** Show explicit verbal status labels and warranty end date/days remaining; do not rely on badge color alone.
- **UX-DR9:** Show approval requester, step, assigned approver, prior decisions, and decision consequence; disable stale/unauthorized actions and make recent decisions visible.
- **UX-DR10:** Preview workflow edits with moved pending requests, retained decisions, new decisions, and missing approvers before saving.
- **UX-DR11:** Distinguish approved, waiting for stock, awaiting handover confirmation, disputed, and fulfilled; show the staff next action on a dispute.
- **UX-DR12:** Show staff and Employee confirmations on the same Asset separately; keep request/onboarding item open until both confirm or a reasoned cancellation occurs.
- **UX-DR13:** Show import mapped columns, valid/invalid/conflict counts, row errors, explicit choices, and a receipt separating committed/skipped/failed/unresolved rows with retry/download paths.
- **UX-DR14:** Show audit actor, action, subject, outcome, and time, with permitted detail links and no secret values.
- **UX-DR15:** Show connector state, requested scopes, last successful sync, errors, and disconnect; present matched/unmatched/ambiguous MDM observations for staff review.
- **UX-DR16:** Keep Supplier contacts attached to Supplier detail, Purchase orders linked to Supplier and received Assets, and renamed Department/Location values readable everywhere.
- **UX-DR17:** Use explicit action verbs and subject identifiers; confirm destructive or hard-to-reverse actions with their consequence. A status badge is never an action.
- **UX-DR18:** Keep one dialog layer, Escape/Close/Cancel, focus trap and focus return, unsaved-change warning, field-linked errors, and visible success result.
- **UX-DR19:** Keep page identity visible during loading; distinguish empty, no permission, expired session, uncertain save, stale record, relationship repair, blocked approval, disputed handover, partial import, and integration failure states with a next action.
- **UX-DR20:** Meet WCAG 2.2 AA for keyboard/pointer parity, focus order/visibility, error association and announcements, chart alternatives, non-color status, and distinct repeated-action names.
- **UX-DR21:** On wide desktop use persistent navigation and table/detail workspace; on compact widths collapse navigation and stack forms; on phone provide a drawer and single-column request/approval/handover/lookup flows.
- **UX-DR22:** Use the provisional DESIGN token palette, Plus Jakarta Sans/DM Sans pairing, 4/8/12/16/24/32 px spacing, radius and component rules; verify rendered state contrast before release.
- **UX-DR23:** Keep the current shell for functional delivery; defer the user's more colorful, interactive visual exploration until core workflows operate, without changing state semantics.
- **UX-DR24:** Keep page primary actions near title/toolbars, Asset identity/state before related history, visible subject/state/action in compact rows, and exactly one clear primary action per task step.

### FR Coverage Map

| Requirement | Primary epic |
| --- | --- |
| FR-1 Asset register | Epic 2 — Trusted inventory and custody |
| FR-2 Asset detail | Epic 2 — Trusted inventory and custody |
| FR-3 Lifecycle status | Epic 2 — Trusted inventory and custody |
| FR-4 Employee directory | Epic 2 — Trusted inventory and custody |
| FR-5 Assignment | Epic 2 — Trusted inventory and custody |
| FR-6 Maintenance | Epic 2 — Trusted inventory and custody |
| FR-7 Warranty | Epic 2 — Trusted inventory and custody |
| FR-8 Onboarding | Epic 4 — Employee arrivals and departures |
| FR-9 Offboarding | Epic 4 — Employee arrivals and departures |
| FR-10 Asset requests | Epic 3 — Request and receive an Asset |
| FR-11 Approval setup | Epic 3 — Request and receive an Asset |
| FR-12 Approval decisions | Epic 3 — Request and receive an Asset |
| FR-13 Approval Center | Epic 3 — Request and receive an Asset |
| FR-14 Fulfillment | Epic 3 — Request and receive an Asset |
| FR-15 Suppliers | Epic 2 — Trusted inventory and custody |
| FR-16 Supplier contacts | Epic 2 — Trusted inventory and custody |
| FR-17 Purchase orders | Epic 5 — Purchase and receive equipment |
| FR-18 Departments | Epic 2 — Trusted inventory and custody |
| FR-19 Locations | Epic 2 — Trusted inventory and custody |
| FR-20 Reports | Epic 6 — Operational visibility |
| FR-21 CSV export | Epic 7 — Controlled data exchange |
| FR-22 Import | Epic 7 — Controlled data exchange |
| FR-23 Import templates | Epic 7 — Controlled data exchange |
| FR-24 Audit | Epic 1 — Secure, accountable Company workspace; each later epic emits its own events |
| FR-25 Dashboard | Epic 6 — Operational visibility |
| FR-26 Administration | Epic 1 — Secure, accountable Company workspace |
| FR-27 Authentication | Epic 1 — Secure, accountable Company workspace |
| FR-28 Integrations | Epic 8 — Connect external services safely |

All 28 FRs have one primary epic. Cross-cutting access, Audit events, mobile access, and usability are acceptance conditions in the affected epics rather than isolated technical epics.

## Epic List

### Epic 1: Secure, accountable Company workspace

A Company admin can self-sign up, enter a working isolated Instance, invite staff, edit built-in or custom roles, protect the final admin, and inspect an initial Audit trail. Local installations work offline for sign-in and core records; cloud installations use hosted identity.

**FRs covered:** FR-24, FR-26, FR-27.  
**Foundation within the user journey:** Instance catalog/database provisioning, server-side permissions, session protection, portable local/cloud identity, and Audit recording. Later epics extend the same Company and Audit boundaries.

### Epic 2: Trusted inventory and custody

Authorized staff can maintain Assets, Employees, Suppliers and contacts, Departments, and Locations; assign and return equipment, record service, monitor warranties, and see linked history with consistent availability. This converts the completed browser-local slice into authoritative Company-backed workflows.

**FRs covered:** FR-1–FR-7, FR-15–FR-16, FR-18–FR-19.  
**Depends on:** Epic 1 for Company identity, access, and Audit. **Risk boundary:** confirm prototype data provenance and preserve/repair real legacy links during migration.

### Epic 3: Request and receive an Asset

Employees can request Assets, track their own progress, obtain a Company-configured sequence of one-person approvals, and receive equipment through a two-party confirmed handover. Approvers have a live queue; staff resolve stock shortages and disputes without false custody.

**FRs covered:** FR-10–FR-14.  
**Depends on:** Epics 1–2 for identity, inventory, and exclusive Asset claims. Approval alone is not fulfillment.

### Epic 4: Employee arrivals and departures

Staff can provision a new Employee and close a departing Employee's custody and access with every planned item or outstanding Asset accounted for.

**FRs covered:** FR-8–FR-9.  
**Depends on:** Epics 1–3 for access, custody, and the two-party handover command; existing request flows stay functional without onboarding/offboarding.

### Epic 5: Purchase and receive equipment

Authorized staff can record a Supplier-linked Purchase order, track partial/full receipts or cancellation, and link acquired Assets to the order.

**FRs covered:** FR-17.  
**Depends on:** Epic 2 for Suppliers and Assets; no request workflow is required to procure stock.

### Epic 6: Operational visibility

Staff and leaders can inspect the twelve live operational counts, linked charts, recent requests and activity, and the department/supplier reports, then drill into the same filtered records used to calculate each figure.

**FRs covered:** FR-20, FR-25.  
**Depends on:** Earlier records for populated views; all views also behave correctly when an Instance has no records. Report CSV actions arrive in Epic 7.

### Epic 7: Controlled data exchange

Authorized staff can download correctly escaped CSV datasets and templates, preview CSV/Excel imports, resolve collisions explicitly, commit valid rows, and retry failures from a durable receipt without duplicate records.

**FRs covered:** FR-21–FR-23.  
**Depends on:** Earlier source records and Company permissions. Import/export remains usable without Epic 8 connectors.

### Epic 8: Connect external services safely

A Company admin can review and authorize Entra/OIDC sign-in, read-only Intune/Jamf observations, and opt-in read-only MCP access; staff can inspect sync outcomes and reconcile ambiguous devices without silent custody changes.

**FRs covered:** FR-28.  
**Depends on:** Epic 1 identity/permission controls and Epic 2 Assets; integrations are optional per Company and core local workflows remain available without them.

## Epic 1: Secure, accountable Company workspace

A Company admin can self-sign up, enter a working isolated Instance, invite staff, edit built-in or custom roles, protect the final admin, and inspect an initial Audit trail. Local installations work offline for sign-in and core records; cloud installations use hosted identity.

### Story 1.1: Create an isolated Company Instance

**Requirements:** FR-26, FR-27

As a prospective Company admin,
I want to verify my identity and create my Company Instance,
So that my staff can begin in a workspace no other Company can access.

**Acceptance Criteria:**

**Given** a fresh local installation without internet
**When** the first admin completes the configured local sign-up and verification flow
**Then** one active Company Instance and its own PostgreSQL database are created
**And** the verified admin enters that Instance and core sign-in remains available offline.

**Given** an Instance creation request is retried or provisioning fails
**When** the admin resumes the attempt
**Then** the flow shows pending, active, or failed state and a safe retry
**And** no second Company database or first-admin account is created.

**Given** a verified identity already belongs to another Instance in the same catalog
**When** it tries to create or join this Instance
**Then** the attempt is rejected
**And** neither Company's records or account details are disclosed.

**Given** a signed-in admin sends a request containing another Instance ID or database name
**When** the API routes that request
**Then** it uses the verified session and catalog binding only
**And** the cross-Instance attempt is denied and audited.

### Story 1.2: Sign in and resume a permitted task

**Requirements:** FR-27

As a Company member,
I want to sign in and return to the task I opened,
So that I can work securely from my Company workspace.

**Acceptance Criteria:**

**Given** an existing local member and an installation with no internet connection
**When** the member signs in through the configured local OIDC service
**Then** the server creates a session bound to that member's Company
**And** no credentials or bearer tokens are stored in browser localStorage.

**Given** an existing member of a cloud-hosted Instance
**When** the member signs in through the configured hosted provider
**Then** the same application identity boundary creates a Company-bound session
**And** provider claims alone do not grant Company permissions.

**Given** an unauthenticated deep link to a Company page
**When** the member signs in
**Then** they return to that page only if currently permitted
**And** an unauthorized destination reveals no record metadata.

**Given** a permitted member on desktop, tablet, or phone
**When** they navigate the Company workspace
**Then** only authorized destinations appear with Company identity and current section visible, using persistent, collapsed, or drawer navigation as space permits
**And** no Company switcher or hidden-only route protection appears.

**Given** a member signs out or their session expires or is revoked
**When** they revisit a protected page or API route
**Then** access is denied until fresh sign-in
**And** ordinary unsent form text is preserved where feasible without retaining credentials or connector secrets.

**Given** a callback with invalid issuer, audience, signature, state, nonce, or PKCE exchange, or a cookie-based mutation without CSRF protection
**When** the API processes it
**Then** the request is rejected without creating a session or committing the mutation
**And** an attributable denial is audited within the Company Instance.

### Story 1.3: Recover access without losing Company administration

**Requirements:** FR-26, FR-27

As a Company member,
I want a safe way to regain local sign-in,
So that I can resume work without weakening my Company's access controls.

**Acceptance Criteria:**

**Given** a member with a local credential who has forgotten it
**When** they complete the configured verified, expiring, single-use recovery flow
**Then** they can set a new credential and prior sessions are revoked
**And** expired or reused recovery proof cannot reset it.

**Given** a local installation without internet
**When** an eligible member uses its configured local recovery method
**Then** recovery can complete without an external service
**And** federated users are instead directed to their identity provider for provider-owned password recovery.

**Given** a proposed user, role, or sign-in change that would remove the last active verified Company admin or the last working recovery path
**When** the Company admin submits it
**Then** the change is blocked with the precise repair action
**And** the Instance retains an effective administrator.

**Given** a completed recovery or blocked admin change
**When** authorized staff inspect its Audit record
**Then** they see actor, subject, outcome, and time
**And** credentials and recovery secrets are absent.

### Story 1.4: Invite and manage Company members

**Requirements:** FR-26, FR-27

As a Company admin,
I want to invite and deactivate colleagues,
So that only the intended people can enter our workspace.

**Acceptance Criteria:**

**Given** an active Company admin
**When** they issue an invitation for one invitee identity
**Then** the invitation names that Company and has an expiry and one-use acceptance link
**And** no account is added to a different Instance.

**Given** an unexpired unused invitation
**When** its named invitee accepts after verified sign-in
**Then** one active Company membership is created
**And** a different identity, expired link, or replay cannot create membership.

**Given** a verified identity already bound to another Instance in the catalog
**When** it tries to accept the invitation
**Then** acceptance is rejected
**And** no records from either Company are disclosed.

**Given** an active Company member
**When** an authorized admin deactivates them
**Then** new Company API access is blocked and active app sessions are revoked
**And** invitation, acceptance, and deactivation outcomes are auditable.

### Story 1.5: Configure Company roles and permissions

**Requirements:** FR-26

As a Company admin,
I want to edit built-in roles, create custom roles, and assign them to members,
So that colleagues see and do only the work they are responsible for.

**Acceptance Criteria:**

**Given** a newly activated Company Instance
**When** its admin opens role settings
**Then** Employee, Manager, Finance, Asset steward, and Company admin defaults and their effective grants are visible
**And** the admin can identify which grants control data access and actions.

**Given** an active Company admin
**When** they edit a built-in role, create a custom role, or change a member's roles
**Then** the change affects only that Company and takes effect on the next API access
**And** an existing session does not retain a revoked grant.

**Given** an Employee without a grant to inspect another person's records or an approver without the assigned current task
**When** they use navigation or call the API directly
**Then** the action is hidden or denied without revealing record metadata
**And** provider identity claims or UI visibility cannot bypass Company permissions.

**Given** a proposed role change that would remove the last effective admin or recovery path
**When** it is submitted
**Then** it is blocked with a repair action
**And** successful or denied role changes are audited with relevant before/after grants.

### Story 1.6: Inspect Company activity

**Requirements:** FR-24

As an authorized Company colleague,
I want to inspect an activity trail,
So that I can understand who changed access or records and what happened.

**Acceptance Criteria:**

**Given** a committed Company change
**When** an authorized viewer inspects Audit Logs
**Then** its entry shows actor, entity type and name, description, outcome, relevant before/after state, and UTC time
**And** secrets and recovery material are absent.

**Given** attributable denied access or a failed Company action
**When** the viewer inspects Audit Logs
**Then** a failure outcome is visible even though no business change committed
**And** it identifies the subject and reason without exposing protected data.

**Given** an authorized viewer
**When** they open, search, or filter Audit Logs
**Then** only their Company's permitted entries are returned in time order
**And** a member without the grant cannot retrieve the page or API data.

**Given** a request for recent activity
**When** the API returns the latest permitted entries
**Then** it uses the same Company scope and ordering as Audit Logs
**And** the result can be shown on the Overview when that page is built.

### Story 1.7: Run a Company workspace on a local server

**Requirements:** FR-27; NFR-10, NFR-11; AR-10

As a Company operator,
I want a repeatable local installation,
So that staff can sign in and manage records even when the internet is unavailable.

**Acceptance Criteria:**

**Given** a clean local server
**When** the operator applies the documented deployment bundle
**Then** the same web/API and worker code, PostgreSQL, and configured local identity service start with persistent data
**And** core sign-in, Company records, and queued local work remain usable with external connectivity disabled.

**Given** an application upgrade
**When** the operator applies versioned catalog and Company migrations
**Then** existing Company data remains available and a failed migration is visible before traffic resumes
**And** the Node.js 24 target, health checks, and secret configuration are documented and verified.

### Story 1.8: Run a Company workspace on AWS

**Requirements:** FR-27; NFR-11; AR-10

As a Company operator,
I want a documented low-cost AWS deployment,
So that a cloud customer can use the same isolated product.

**Acceptance Criteria:**

**Given** an AWS environment with configured hosted identity
**When** the operator deploys the application artifact and managed PostgreSQL
**Then** web/API and worker operate with a catalog and separate Company databases
**And** a two-Company smoke check rejects cross-Company requests, jobs, and exports.

**Given** an application upgrade or background-job failure
**When** the operator inspects deployment health
**Then** per-Company migration state, capped database connections, and failed jobs are visible
**And** secrets are kept out of application logs and browser configuration.

### Story 1.9: Run a Company workspace on Azure

**Requirements:** FR-27; NFR-11; AR-10

As a Company operator,
I want a documented Azure deployment,
So that a cloud customer can choose Azure without a different business application.

**Acceptance Criteria:**

**Given** an Azure environment with configured hosted identity
**When** the operator deploys the same application artifact against managed PostgreSQL
**Then** the Company catalog, per-Company databases, API, and worker function as on AWS
**And** a two-Company smoke check rejects cross-Company requests, jobs, and exports.

**Given** a Company migration or background-job failure
**When** the operator inspects health
**Then** the affected Instance and retry path are visible without leaking protected data
**And** business modules contain no Azure-only implementation path.

### Story 1.10: Restore one Company without crossing into another

**Requirements:** NFR-12; AR-10 (no direct FR)

As a Company operator,
I want to back up and restore one Instance,
So that a customer can recover its own records without replacing another Company's data.

**Acceptance Criteria:**

**Given** multiple Company databases on a PostgreSQL server
**When** the operator takes a documented logical backup of one Company and the catalog mapping it needs
**Then** that Company's records and migration version are recoverable
**And** no other Company database is included as operational data.

**Given** a restore rehearsal into a safe target
**When** the operator restores the Company and runs integrity checks
**Then** memberships, Assets when present, Audit history, and job state are consistent with the backup point
**And** another Company's data and routing remain unchanged.

**Given** a backup or restore failure
**When** the operator reviews its result
**Then** the failed Instance, stage, and safe retry/rollback action are clear
**And** a server-level snapshot alone is not represented as a tested per-Company restore.

## Epic 2: Trusted inventory and custody

Authorized staff can maintain Assets, Employees, Suppliers and contacts, Departments, and Locations; assign and return equipment, record service, monitor warranties, and see linked history with consistent availability. This converts the completed browser-local slice into authoritative Company-backed workflows.

### Story 2.1: Manage Suppliers and their contacts

**Requirements:** FR-15, FR-16

As an authorized staff member,
I want to maintain Suppliers and named contacts,
So that Asset records and purchasing work can point to the right people and organizations.

**Acceptance Criteria:**

**Given** a member with the Supplier grant
**When** they create, view, edit, list, or search Suppliers
**Then** only their Company's Suppliers are available
**And** a member without the grant cannot retrieve or change them through the API.

**Given** a Supplier
**When** staff open its detail and add or edit a named contact through the separate contact form
**Then** the detail shows the contact and linked Assets
**And** the contact remains attached by stable Supplier ID after either name changes.

**Given** a Supplier with several contacts or a contact form with invalid fields
**When** staff save a valid change or encounter validation
**Then** multiple contacts remain distinct or the error names the field to fix
**And** entered values remain available for correction.

**Given** a Supplier or contact change
**When** it commits
**Then** a Company-scoped Audit entry is recorded
**And** an empty Supplier list offers an authorized create action.

### Story 2.2: Manage Departments and Locations

**Requirements:** FR-18, FR-19

As an authorized staff member,
I want to maintain our Department names and physical Locations,
So that inventory can be organized using current Company values.

**Acceptance Criteria:**

**Given** a member with the relevant Company grant
**When** they create, view, edit, or list Departments or Locations
**Then** only their Company's records are available
**And** unauthorized members cannot use those API routes.

**Given** an existing Department or Location
**When** its name changes
**Then** the record keeps its stable ID
**And** references to that ID remain valid and display the current name.

**Given** missing or invalid form values or an empty list
**When** staff save or open the list
**Then** the form identifies values to fix without losing entered text or the list offers an authorized create action
**And** no invalid record is committed.

**Given** a Department or Location change or a value from another Company
**When** the API processes the action
**Then** valid local changes are audited and cross-Company references are rejected
**And** the other Company's value is not disclosed.

### Story 2.3: Record and find Company Assets

**Requirements:** FR-1, FR-2, FR-3

As an Asset steward,
I want to create and find Assets with their key details,
So that our inventory is reliable and easy to inspect.

**Acceptance Criteria:**

**Given** an Asset steward with the create grant
**When** they save an Asset with tag, name, category, serial number, condition, status, Department, Location, and Supplier
**Then** a stable Asset record is created with a Company-unique tag
**And** every referenced Department, Location, and Supplier belongs to the same Company.

**Given** Assets in available, assigned, under-maintenance, damaged, lost/stolen, or retired/disposed state
**When** an authorized member searches or filters the Asset list
**Then** the list and counts use the same effective-status projection
**And** result count and clear-filter action are visible while assigned and under-maintenance states remain controlled by lifecycle actions.

**Given** an Asset
**When** an authorized member opens its detail
**Then** identity and current state appear first with a linked Supplier
**And** custody, service, and warranty sections show linked records or clear empty states while row identity, state, and View action remain visible.

**Given** a duplicate tag or invalid field, or a successful Asset create
**When** the steward submits the form and reloads the page
**Then** errors identify the field without losing input, or the committed Asset persists through the Company API
**And** a successful create is audited while browser-local storage is not the source of truth.

**Given** a keyboard user or a phone-sized screen
**When** they open, edit, close, or submit the Asset form and inspect an Asset row
**Then** focus stays visible, a dialog traps and restores focus, errors are associated with fields, and identity/state/actions remain discoverable
**And** Escape/Close/Cancel and unsaved-change warning work in a single dialog layer, one primary action stays near the page title or toolbar, and provisional DESIGN tokens pass rendered WCAG 2.2 AA status contrast.

### Story 2.4: Edit, retire, or delete an Asset safely

**Requirements:** FR-1, FR-3

As an Asset steward,
I want to correct Asset details and retire or delete eligible records,
So that the register stays accurate without losing custody history.

**Acceptance Criteria:**

**Given** an existing Asset and an authorized steward
**When** the steward edits its fields or tag
**Then** the Asset keeps its stable ID and linked records
**And** the new tag remains Company-unique and all references stay within the Company.

**Given** a stale edit or invalid field/reference
**When** the steward submits it
**Then** the API rejects the conflict or validation with an actionable reload or field correction
**And** it does not silently overwrite newer state or discard entered values.

**Given** an unreferenced Asset or an Asset with Assignment, Maintenance, or Warranty history
**When** the steward requests hard deletion
**Then** only the unreferenced Asset can be deleted after a subject-naming confirmation
**And** linked history blocks deletion with retirement offered instead.

**Given** an Asset with active custody or open service
**When** the steward tries to mark it retired, lost/stolen, or damaged in a way that bypasses lifecycle rules
**Then** the change is rejected with the required next action
**And** successful changes and attributable denied deletion attempts are audited.

### Story 2.5: Maintain the Employee directory

**Requirements:** FR-4

As an authorized staff member,
I want to maintain Employee records and link them to Company members,
So that custody and employee-only views identify the right person.

**Acceptance Criteria:**

**Given** a member with the Employee grant
**When** they create, view, edit, list, or search Employees
**Then** records include Company-unique employee ID, name, email, job title, and employment status
**And** only their Company's Employees are returned.

**Given** an existing Employee and an active Company member
**When** staff rename the Employee or link that member to the record
**Then** the Employee keeps its stable ID and the API can resolve that member's own record
**And** a duplicate or cross-Company member link is rejected.

**Given** a duplicate employee ID, invalid email, or missing required field
**When** staff submit the form
**Then** the specific error is shown
**And** entered values remain available for correction.

**Given** an Employee with active custody
**When** staff try to mark them fully offboarded as a shortcut
**Then** the change is blocked with return/offboarding guidance
**And** successful Employee changes are audited.

### Story 2.6: Assign and return an Asset

**Requirements:** FR-5, FR-3

As an Asset steward,
I want to assign available equipment to an active Employee and record its return,
So that the register shows current and past custody.

**Acceptance Criteria:**

**Given** an available Asset and active Employee in the same Company
**When** an authorized steward assigns the Asset
**Then** one active Assignment links their stable IDs and appears on both details
**And** the Asset's effective status becomes assigned.

**Given** an unavailable Asset, inactive Employee, or competing active Assignment
**When** a member attempts assignment
**Then** the API rejects it with the specific reason
**And** concurrent or retried submissions cannot create two active Assignments.

**Given** an active Assignment
**When** an authorized steward records a valid return date
**Then** the history remains, custody ends, and an otherwise eligible Asset becomes available
**And** an earlier-than-assignment date is rejected while repeating a completed return is safe.

**Given** a committed Assignment or return
**When** either Asset or Employee detail or an own-assets query is read
**Then** it reflects the same current custody and Audit evidence from the Company transaction
**And** an Employee sees only their own assigned Assets unless granted wider access.

### Story 2.7: Open and complete Asset maintenance

**Requirements:** FR-6, FR-3

As an Asset steward,
I want to record service without losing custody history,
So that unavailable equipment is clearly separated from ready stock.

**Acceptance Criteria:**

**Given** an eligible Asset
**When** an authorized steward opens service
**Then** one open Maintenance record is created and shown in the dedicated view
**And** a second open service or service on a retired/lost Asset is rejected.

**Given** an Asset under open service with or without active Employee custody
**When** staff inspect inventory
**Then** its effective status is under maintenance and it is excluded from available stock
**And** any active Assignment remains linked to the Employee.

**Given** an Asset under service
**When** its Assignment is returned or service is completed
**Then** return leaves it under maintenance, while service completion restores assigned if custody remains or available otherwise
**And** details, filters, and counts agree with the same status projection.

**Given** invalid service dates, missing required details, or a repeated completion
**When** staff submit the action
**Then** invalid input is rejected with a repair message and repeated completion is safe
**And** committed service/status changes have Company Audit evidence.

### Story 2.8: Monitor linked Asset warranties

**Requirements:** FR-7, FR-2

As an Asset steward,
I want to record coverage dates and see when warranties expire,
So that I can act before support runs out.

**Acceptance Criteria:**

**Given** an Asset in the same Company
**When** authorized staff create or edit a Warranty with provider, start date, and end date
**Then** it remains linked by stable Asset ID
**And** invalid or reversed dates are rejected without losing entered values.

**Given** a Warranty
**When** staff open its view or parent Asset detail
**Then** provider, dates, remaining calendar days, and a text status are shown
**And** status is active above 30 days, expiring from 30 through zero days, and expired after the end date.

**Given** the Company's calendar day advances
**When** the Warranty or expiring-Warranty query is read
**Then** the status and days remaining are recomputed without a record write
**And** the later dashboard can use the same expiring definition.

**Given** a Warranty edit or a link to another Company's Asset
**When** the API processes it
**Then** only permitted local changes commit and are audited
**And** the cross-Company reference is rejected without disclosure.

### Story 2.9: Preserve lifecycle records during service migration

**Requirements:** AR-13; FR-1–FR-7 migration support

As an existing steward,
I want saved lifecycle records to move safely into my Company workspace,
So that adopting the shared register does not erase or guess my history.

**Acceptance Criteria:**

**Given** a browser-local lifecycle dataset
**When** migration is prepared
**Then** staff can establish whether its records are real Company data or demo data
**And** demo records are not silently treated as customer inventory.

**Given** real browser-local lifecycle data and a selected Company Instance
**When** the migration runs
**Then** a recoverable original snapshot is retained and valid Assets, Employees, Assignments, Maintenance, and Warranties move with stable links and history
**And** the Company database becomes authoritative for those records after successful transfer.

**Given** ambiguous/unmatched legacy name links, invalid IDs, or corrupt storage
**When** migration examines those records
**Then** ambiguous links remain visible for human repair and invalid input produces a clear non-destructive error
**And** the system does not guess a relationship or erase the original data.

**Given** a completed migration or unrelated browser-local datasets
**When** migration is retried or the app is used
**Then** transferred records are not duplicated
**And** unrelated saved datasets remain preserved for their later owner stories.

## Epic 3: Request and receive an Asset

Employees can request Assets, track their own progress, obtain a Company-configured sequence of one-person approvals, and receive equipment through a two-party confirmed handover. Approvers have a live queue; staff resolve stock shortages and disputes without false custody.

### Story 3.1: Configure an approval path

**Requirements:** FR-11

As a Company admin,
I want to set the number, order, and approver rule for request steps,
So that requests follow how my Company actually approves equipment.

**Acceptance Criteria:**

**Given** a Company admin configuring the approval path
**When** they create, reorder, rename, or remove steps
**Then** each step has a stable ID, name, approver role/rule, and single-person decision mode
**And** the manager–finance–asset-staff sequence remains an editable example rather than a fixed pipeline.

**Given** a draft approval path
**When** the admin previews it
**Then** the ordered path and steps without exactly one eligible approver are identified
**And** an unresolvable required step cannot be activated.

**Given** a valid path
**When** the admin activates it
**Then** it becomes the Company's version for new requests and the action is audited
**And** another Company's path cannot be changed or read.

**Given** existing requests pending approval
**When** the admin attempts to change the active path
**Then** activation is blocked with a clear pending-request migration requirement
**And** those requests are not silently reassigned.

### Story 3.2: Submit and track my Asset requests

**Requirements:** FR-10, FR-12

As an Employee,
I want to request equipment and see its progress,
So that I know who must act next.

**Acceptance Criteria:**

**Given** a signed-in member linked to an Employee record and a valid active approval path
**When** they submit the needed item and reason
**Then** one Asset request and one ordered Approval task per configured step are created
**And** every task resolves to exactly one eligible approver.

**Given** a required step with no resolvable approver
**When** the Employee attempts submission
**Then** the blocking step and Company-admin next action are named
**And** entered request details remain available without a partial request.

**Given** an Employee opening My Requests or a request detail
**When** the API returns submissions
**Then** only their own requests, current step, permitted next-approver information, and history are shown
**And** another Employee's request remains unavailable through UI and API.

**Given** a repeated submission or an own-work-only Employee without a pending deep link
**When** the action is retried or sign-in finishes
**Then** retries do not duplicate requests/tasks and the Employee lands on My Requests
**And** a successful submission is audited.

### Story 3.3: Decide the current approval task

**Requirements:** FR-12, FR-13

As an assigned approver,
I want to approve or reject a pending task from one queue,
So that the requester gets a reliable decision.

**Acceptance Criteria:**

**Given** a signed-in approver
**When** they open Approval Center
**Then** only their current assigned tasks show requester, requested item, step, prior decisions, and Approve/Reject consequence
**And** their recent decisions appear below the queue with the task operable by keyboard and on phone.

**Given** the current assigned task
**When** its approver approves or rejects it
**Then** role, single-person mode, step name, actor, decision, and time are recorded
**And** approval opens the next step or marks the request approved, while rejection ends the path with a visible reason.

**Given** a different user, former approver, non-current task, repeated click, or concurrent decision
**When** a decision is attempted
**Then** it cannot skip a step or decide the task twice
**And** the rejected or already-committed outcome is clear and attributable failures are audited.

**Given** a valid decision
**When** it commits
**Then** task and parent request state update in one Company transaction with Audit evidence
**And** final approval is displayed as approved rather than fulfilled.

### Story 3.4: Rebase pending requests after a workflow edit

**Requirements:** FR-11

As a Company admin,
I want to preview and apply a changed approval path to pending requests,
So that those requests follow the current Company process without erasing valid decisions.

**Acceptance Criteria:**

**Given** a draft change to the active approval workflow
**When** the admin previews it
**Then** affected pending requests, retained decisions, newly required decisions, and missing approvers are identified
**And** no request changes before the admin saves.

**Given** a valid new workflow version
**When** the admin applies it
**Then** a completed approval stays credited only if stable step ID and approver rule still match
**And** removed steps cease blocking, changed/added steps create current tasks, and all past decisions remain readable and audited.

**Given** a completed request or an unassignable required step
**When** the new workflow is evaluated
**Then** completed request history stays unchanged or activation is blocked with affected request and repair action
**And** no pending request enters a step with no eligible approver.

**Given** a superseded task version, concurrent edit, or retry
**When** a decision or rebase is submitted
**Then** stale decisions cannot commit and duplicate tasks are not created
**And** earlier decisions are not lost.

### Story 3.5: Reassign a blocked approval task

**Requirements:** FR-13

As a Company admin,
I want to reassign a pending task whose approver has left or lost access,
So that the request can move without bypassing its required decision.

**Acceptance Criteria:**

**Given** a current pending task with an ineligible approver
**When** an admin assigns one eligible replacement with a reason
**Then** the task remains at the same required step and appears in the replacement's queue
**And** the former approver can no longer decide it.

**Given** no eligible replacement or a task already decided
**When** reassignment is attempted
**Then** the request remains blocked or unchanged with a specific explanation
**And** no historical decision is rewritten.

**Given** a valid reassignment
**When** it commits
**Then** the request, task, and Audit history record old and new assignees, actor, reason, and time
**And** retrying cannot create a second pending decision.

### Story 3.6: Reserve an approved Asset for handover

**Requirements:** FR-14

As an Asset steward,
I want to select and confirm the Asset I am handing over,
So that an approved request promises one real item without competing claims.

**Acceptance Criteria:**

**Given** an approved request with no eligible available Asset
**When** staff open fulfillment
**Then** it remains approved and waiting for stock
**And** no Assignment or completed handover is implied.

**Given** an approved request and an eligible unclaimed Asset
**When** authorized staff propose handover and confirm their side
**Then** one exclusive Company-database Asset claim is created and the exact tag is shown to the requester
**And** the Asset disappears from available-for-handover choices while custody remains unchanged.

**Given** another handover, direct Assignment, service command, or concurrent proposal for the claimed Asset
**When** it attempts to use the Asset
**Then** the conflict is rejected without promising the same Asset twice
**And** the affected request stays open with a next action.

**Given** staff replace a wrongly chosen Asset or cancel a proposal with a reason
**When** the change commits
**Then** the old claim is released and any new claim is obtained atomically
**And** the change is visible in request history and Audit Logs.

### Story 3.7: Confirm or dispute receipt

**Requirements:** FR-14

As a requesting Employee,
I want to confirm that I received the specified Asset or report a problem,
So that the request closes only when the handover is real.

**Acceptance Criteria:**

**Given** staff confirmation and an active claim for the approved request's Asset
**When** the authenticated requester confirms receipt of that same tag
**Then** one active Assignment begins, the claim releases, and the request becomes fulfilled in one Company transaction
**And** Asset, Employee, and request details agree on custody whether confirmation was completed by keyboard or on phone.

**Given** an Employee who reports non-receipt or damage
**When** they submit a reason instead of confirming
**Then** the request stays open and appears in the asset-responsible staff queue for correction, replacement, or reasoned cancellation
**And** no active Assignment begins.

**Given** a stale claim, changed Asset state, wrong requester, or repeated confirmation
**When** confirmation is attempted
**Then** an invalid action cannot close the request or create duplicate custody
**And** a failed check leaves it open with a safe staff resolution path.

**Given** a resolved dispute and replacement or corrected handover
**When** both parties confirm the resolved Asset
**Then** the request closes once with decision and handover history retained
**And** Audit Logs identify the actors, outcome, and time without secrets.

## Epic 4: Employee arrivals and departures

Staff can provision a new Employee and close a departing Employee's custody and access with every planned item or outstanding Asset accounted for.

### Story 4.1: Plan an Employee's onboarding Assets

**Requirements:** FR-8

As an authorized colleague,
I want to create an onboarding case with planned equipment,
So that everyone can see what the new Employee still needs.

**Acceptance Criteria:**

**Given** an Employee in the same Company
**When** authorized staff start onboarding and add planned Asset items
**Then** the case lists each item, responsible staff, and outstanding state
**And** it is linked by stable Employee ID without creating custody prematurely.

**Given** a planned item no longer needed
**When** authorized staff cancel that item with a reason
**Then** the item remains visible as cancelled with actor and time
**And** a blank reason or another Company's Employee is rejected.

**Given** an onboarding case with outstanding items
**When** staff inspect the case or Employee detail
**Then** the remaining work and next action are clear
**And** the case cannot be closed as complete while an item is still outstanding.

### Story 4.2: Provision and confirm an onboarding item

**Requirements:** FR-8

As an authorized colleague,
I want to hand an available Asset to the new Employee and record both confirmations,
So that onboarding creates accurate custody rather than a paper assignment.

**Acceptance Criteria:**

**Given** an outstanding onboarding item and an available unclaimed Asset
**When** staff select and propose that Asset
**Then** an exclusive Asset claim identifies the item and tag
**And** competing handovers, direct Assignment, or service cannot use the claimed Asset.

**Given** a valid claim and staff confirmation
**When** the authenticated Employee confirms receipt of the same Asset
**Then** one active Assignment is created and the onboarding item becomes fulfilled in one Company transaction
**And** Employee and Asset details show the same custody.

**Given** unavailable stock, Employee dispute, stale claim, or repeated confirmation
**When** the action occurs
**Then** the item stays open with a named staff next action and no duplicate Assignment
**And** disputed or replaced claims follow the audited handover resolution path.

**Given** every planned item is fulfilled or cancelled with a reason
**When** authorized staff close the onboarding case
**Then** it closes with its full item history
**And** otherwise closure is blocked with the outstanding items listed.

### Story 4.3: Account for departing Employee Assets

**Requirements:** FR-9

As an authorized staff member,
I want to review and resolve every Asset held by a departing Employee,
So that equipment is returned or an exception is documented.

**Acceptance Criteria:**

**Given** an Employee with active Assignments
**When** staff start offboarding
**Then** the case lists every Asset, custody state, and required next action
**And** no Assignment is hidden because an Asset is under maintenance.

**Given** an Asset being returned
**When** authorized staff record its return
**Then** active custody ends and history retains the return date
**And** an Asset under service remains under maintenance until service completes.

**Given** a lost, damaged, or retired exception
**When** staff document its reason and disposition
**Then** the Asset is accounted for without falsely recording a normal return
**And** the exception, actor, and state change are audited.

**Given** an unaccounted Asset or an exception without a reason
**When** staff try to mark custody complete
**Then** the case stays open with that exact item named
**And** repeated return/exception actions do not create duplicate history.

### Story 4.4: Revoke access and close offboarding

**Requirements:** FR-9

As an authorized staff member,
I want to revoke the departing Employee's product access and close the case,
So that their Company data is protected after all equipment is accounted for.

**Acceptance Criteria:**

**Given** a departing Employee linked to a Company member
**When** authorized staff revoke Instance access
**Then** current app sessions and new API requests are blocked
**And** Employee and Assignment history remains readable to permitted staff.

**Given** an external identity provider owns the sign-in identity
**When** offboarding records its removal handoff
**Then** responsible admin, outcome, and time are visible
**And** the handoff is not treated as proof that Instance sessions were revoked.

**Given** unresolved custody, active Instance access, or an attempt to remove the last effective Company admin
**When** staff request case closure
**Then** closure is blocked with each outstanding action named
**And** the verified admin recovery path remains intact.

**Given** every Asset is accounted for and Instance access is revoked
**When** authorized staff close the case
**Then** it closes once and the Employee's status and Audit history reflect the outcome
**And** a repeated closure cannot alter custody or access again.

## Epic 5: Purchase and receive equipment

Authorized staff can record a Supplier-linked Purchase order, track partial/full receipts or cancellation, and link acquired Assets to the order.

### Story 5.1: Create and manage a Supplier purchase order

**Requirements:** FR-17

As a procurement colleague,
I want to record an order against the right Supplier,
So that planned Asset purchases are traceable before stock arrives.

**Acceptance Criteria:**

**Given** an authorized member and a Supplier in the same Company
**When** they create a Purchase order with order reference, items, quantities, and relevant dates
**Then** it is saved in ordered state and linked to that Supplier
**And** another Company's Supplier cannot be selected.

**Given** an existing ordered Purchase order
**When** authorized staff edit it or cancel its unreceived remainder with a reason
**Then** the current status and history remain visible
**And** previously received Assets, if any, are not erased.

**Given** missing quantities, duplicate order reference within the Company, or an unauthorized edit
**When** the form is submitted
**Then** it is rejected with specific correction or denial
**And** entered values survive validation without leaking another Company's order.

**Given** a committed order change
**When** staff open Supplier or Purchase order detail
**Then** the order and Supplier link appear consistently
**And** an Audit entry identifies actor, subject, outcome, and time.

### Story 5.2: Receive Assets against a purchase order

**Requirements:** FR-17

As a procurement colleague,
I want to record partial or complete receipt and link acquired Assets,
So that the register shows what arrived and where it came from.

**Acceptance Criteria:**

**Given** an ordered or partially received Purchase order
**When** authorized staff record a valid received quantity and link its Asset records
**Then** order status becomes partially received or received according to remaining quantity
**And** each linked Asset detail shows the source Purchase order and Supplier.

**Given** an over-receipt, duplicate Asset link, cancelled unreceived remainder, or cross-Company Asset
**When** receipt is attempted
**Then** the invalid portion is rejected without altering previous receipts
**And** the error names the order line and Asset needing correction.

**Given** a repeated receipt request
**When** the API processes it
**Then** no duplicate received quantity or Asset acquisition link is created
**And** successful receipt, cancellation, and failure outcomes are audited.

## Epic 6: Operational visibility

Staff and leaders can inspect the twelve live operational counts, linked charts, recent requests and activity, and the department/supplier reports, then drill into the same filtered records used to calculate each figure.

### Story 6.1: See live linked operational counts

**Requirements:** FR-25

As an authorized staff member,
I want a quick overview of Assets, Employees, requests, and warranties,
So that I can find work needing attention without counting records manually.

**Acceptance Criteria:**

**Given** a Company with inventory and people records
**When** an authorized member opens Overview
**Then** twelve cards show total, available, assigned, under-maintenance, damaged, lost/stolen, and retired Assets; Employees with and without Assets; active Assignments; open requests; and expiring Warranties
**And** each card opens a permitted list with a filter matching its displayed count while a staff member without a requested deep link lands here.

**Given** an Asset assignment, return, service transition, request decision, or calendar-day warranty change
**When** Overview is refreshed
**Then** every affected count derives from the same committed Company records and effective-status projection as its destination list
**And** Employees with Assets are counted by distinct active Employee IDs rather than number of Assignments.

**Given** an empty Instance or a member without permission to a dataset
**When** Overview loads
**Then** permitted zero-state cards have clear labels and links while restricted data is absent
**And** another Company's totals cannot be inferred through the UI or API.

### Story 6.2: Inspect inventory charts and recent work

**Requirements:** FR-25

As an authorized colleague,
I want to see Asset mix and recent work on Overview,
So that I can spot changes and open the relevant record.

**Acceptance Criteria:**

**Given** Company Assets
**When** Overview loads
**Then** a category bar chart and status pie chart use the same Company-scoped count definitions as the Asset list
**And** each chart exposes labels, numeric values, and a linked filtered list without relying on color alone.

**Given** recent Asset requests and Audit entries
**When** the member views activity lists
**Then** only records permitted to that member appear in time order with clear subject and state
**And** a selected item opens its permitted detail or a neutral denial without record metadata.

**Given** loading, empty, or failed activity/chart data
**When** Overview renders
**Then** page identity remains visible with progress or actionable empty/error state
**And** no stale statistic is presented as a newly committed value.

### Story 6.3: Explore Department and Supplier reports

**Requirements:** FR-20

As an authorized operations colleague,
I want to compare Assets by Department and Supplier,
So that I can understand where equipment is deployed and sourced.

**Acceptance Criteria:**

**Given** Company records
**When** Reports opens
**Then** count cards show Assets, Employees, Asset requests, and Suppliers, plus vertical Assets-by-Department bars and horizontal Assets-by-Supplier bars
**And** renamed Departments or Suppliers display their current names through stable links.

**Given** a report bar or count card
**When** the member follows it
**Then** a permitted filtered dataset opens with the same count and stable URL parameters
**And** chart labels and numeric values remain available to keyboard and screen-reader users.

**Given** a Company with no records or a restricted viewer
**When** Reports is read
**Then** zero/empty states are clear and permissions filter the visible data
**And** cross-Company Assets cannot appear in charts, cards, or linked lists.

## Epic 7: Controlled data exchange

Authorized staff can download correctly escaped CSV datasets and templates, preview CSV/Excel imports, resolve collisions explicitly, commit valid rows, and retry failures from a durable receipt without duplicate records.

### Story 7.1: Export permitted Company datasets to CSV

**Requirements:** FR-21

As an authorized staff member,
I want to download a correctly formatted Company dataset,
So that I can analyze or move records without manual copying.

**Acceptance Criteria:**

**Given** an authorized member on Import/Export
**When** they choose Asset, Employee, Supplier, Asset request, or Purchase order export
**Then** only permitted records and fields from their Company are downloaded as CSV
**And** quotes, commas, line breaks, and empty values round-trip through a CSV parser.

**Given** a Reports count card
**When** the member selects its one-click export
**Then** the matching Assets, Employees, requests, or Suppliers dataset is downloaded from the same Company-scoped query definition
**And** a denied export cannot disclose another Company's rows.

**Given** an export attempt
**When** it succeeds or is denied
**Then** the outcome, actor, dataset, and time are audited without file contents or secrets
**And** a failed download gives an actionable retry message.

### Story 7.2: Download import templates

**Requirements:** FR-23

As an authorized staff member,
I want sample CSV templates for common records,
So that my spreadsheet columns match what the importer accepts.

**Acceptance Criteria:**

**Given** the Import/Export page
**When** staff download an Assets, Employees, or Suppliers template
**Then** its headers and sample row match the currently accepted import schema for that dataset
**And** the file parses as CSV with the documented date and required-field formats.

**Given** a template from the current release
**When** its headers and sample row are checked against the published import schema
**Then** the supported columns and sample values pass schema validation
**And** schema drift is reported explicitly rather than silently remapping columns.

### Story 7.3: Preview CSV and Excel rows without writing

**Requirements:** FR-22

As an authorized staff member,
I want to inspect uploaded rows and field mapping first,
So that invalid data is visible before it touches the register.

**Acceptance Criteria:**

**Given** an authorized CSV or Excel upload for a supported dataset
**When** the file is parsed through the selected file-processing adapter
**Then** preview shows mapped columns, valid/invalid/conflicting row counts, stable row identifiers, and field-level errors
**And** no source record is created or changed by opening preview.

**Given** malformed data, unsupported columns, invalid dates, unresolved Company references, or duplicate Asset tags/Employee IDs within the file
**When** validation runs
**Then** affected rows and reasons are shown and both duplicate-key rows remain invalid until corrected
**And** other valid rows remain available for later import.

**Given** an upload from another Instance or a user lacking dataset/field grants
**When** preview is requested
**Then** the file cannot reveal or target unauthorized Company records
**And** an attributable denial is audited.

### Story 7.4: Resolve existing-record import conflicts

**Requirements:** FR-22

As an authorized staff member,
I want to choose what happens to every row matching an existing identifier,
So that a bulk import never overwrites records silently.

**Acceptance Criteria:**

**Given** a preview row matching an existing Asset tag or Employee ID in the Company
**When** staff inspect its proposed field changes
**Then** they must choose update, skip, or cancel for that row before import starts
**And** the keyboard-operable pending choice does not mutate either record.

**Given** a proposed update to a field outside the member's grant
**When** the conflict is evaluated
**Then** update is blocked with the field named
**And** choosing skip does not grant hidden write access.

**Given** duplicate keys within the same file or a changed source record since preview
**When** staff attempt to resolve or later commit those rows
**Then** in-file duplicates remain invalid until corrected and stale matches require a fresh decision
**And** no automatic winner or overwrite is selected.

### Story 7.5: Import valid rows and retry failures safely

**Requirements:** FR-22

As an authorized staff member,
I want valid rows to commit and failed rows to be reported separately,
So that I can finish a bulk update without redoing successful work.

**Acceptance Criteria:**

**Given** a reviewed import with explicit conflict choices
**When** staff start it
**Then** each valid row commits independently through its owner module command, while invalid or unauthorized rows fail with specific reasons
**And** no row writes to another Company's database.

**Given** a completed or interrupted import
**When** staff open its receipt
**Then** committed, skipped, failed, and unresolved rows are identified by stable row ID with a failed-row download path
**And** the receipt states what committed before any failure.

**Given** staff retry only failed rows or submit the same job again
**When** processing resumes
**Then** previously committed rows are not duplicated, skipped choices remain skipped, and unresolved matches still require explicit choice
**And** import outcomes are audited with actor, dataset, row result, and time.

## Epic 8: Connect external services safely

A Company admin can review and authorize Entra/OIDC sign-in, read-only Intune/Jamf observations, and opt-in read-only MCP access; staff can inspect sync outcomes and reconcile ambiguous devices without silent custody changes.

### Story 8.1: Review and control Company connectors

**Requirements:** FR-28

As a Company admin,
I want to see what each connector can access before enabling it,
So that external services are never authorized by surprise.

**Acceptance Criteria:**

**Given** a new Company Instance
**When** its admin opens Integrations
**Then** Entra/OIDC, Intune, Jamf, and MCP options show disconnected with requested data, scopes, and expected access
**And** no external grant or tool endpoint is active by default.

**Given** a supported connector
**When** an admin grants Company-specific consent
**Then** its configuration and grants are bound to that Instance and stored encrypted
**And** a member without connector-admin permission cannot enable it.

**Given** a connected, errored, or disconnected connector
**When** the admin views or disconnects it
**Then** status, last successful sync, and errors are clear, and disconnect blocks new sync/tool access immediately
**And** stored grants are revoked where the provider supports it while Audit history remains.

### Story 8.2: Connect Company Entra or OIDC sign-in

**Requirements:** FR-27, FR-28

As a Company admin,
I want colleagues to use our approved identity provider,
So that sign-in fits our existing accounts without crossing Company boundaries.

**Acceptance Criteria:**

**Given** an admin reviewing Microsoft Entra or a generic OIDC provider
**When** they enter issuer, client, and consent configuration and test it
**Then** sign-in accepts only the intended issuer/audience and verified identity bound to this Instance
**And** a credential or callback from another Instance cannot create membership or access.

**Given** an invited member using the connected provider
**When** they authenticate
**Then** the application binds them to their existing Company membership and checks current Company permissions
**And** provider group claims alone do not grant Asset or admin rights.

**Given** federation becomes unavailable or the admin disables it
**When** an authorized member needs access
**Then** the Instance retains its verified admin recovery path and local installations retain offline local sign-in
**And** disabling federation does not silently lock out the final admin.

### Story 8.3: Sync read-only Intune device observations

**Requirements:** FR-28

As an Asset steward,
I want to compare Intune devices with our register,
So that unmanaged or mismatched equipment becomes visible without changing custody automatically.

**Acceptance Criteria:**

**Given** a Company-admin-authorized Intune connection with read-only scope
**When** initial or repeat sync runs
**Then** device observations are staged for that Company with source identifier, serial, sync time, match state, and errors
**And** the sync cannot change Asset holder or lifecycle status.

**Given** a stable device identifier or serial matching one Asset, no match, or several plausible matches
**When** observations are compared
**Then** matched, unmatched, and ambiguous results are distinct for staff review
**And** no ambiguous result is applied automatically.

**Given** missing consent, provider failure, retry, or disconnect
**When** sync is attempted
**Then** the hub shows outcome and last successful sync, retry does not duplicate observations, and disconnected sync stops
**And** grants and Company scope are enforced for the background job.

### Story 8.4: Sync read-only Jamf device observations

**Requirements:** FR-28

As an Asset steward,
I want to compare Jamf devices with our register,
So that Apple equipment is included in the same review process.

**Acceptance Criteria:**

**Given** a Company-admin-authorized Jamf connection with read-only scope
**When** initial or repeat sync runs
**Then** observations enter the same Company-scoped match/review view with source identifier, serial, sync time, and errors
**And** Jamf cannot directly change Asset holder or lifecycle status.

**Given** unique, unmatched, or ambiguous device identifiers
**When** observations are compared
**Then** staff can distinguish each match state and its source
**And** a serial collision does not silently choose an Asset.

**Given** provider failure, retry, or disconnect
**When** the worker processes Jamf jobs
**Then** status and last successful sync remain visible and no duplicate observation or post-disconnect sync appears
**And** the worker resolves the verified Company Instance rather than a payload-supplied database.

### Story 8.5: Reconcile external device observations

**Requirements:** FR-28

As an Asset steward,
I want to resolve unmatched or ambiguous MDM observations,
So that external inventory improves our records without overriding confirmed custody.

**Acceptance Criteria:**

**Given** Intune or Jamf observations awaiting review
**When** an authorized steward opens the reconciliation queue
**Then** source, stable device identifier, serial, possible Asset matches, and last sync state are visible
**And** a member without the grant or in another Company cannot inspect them.

**Given** an unmatched or ambiguous observation
**When** staff select a matching Asset, mark it unmatched, or defer with a reason
**Then** the decision and source evidence are recorded for that Company
**And** Asset lifecycle status and Employee custody do not change silently.

**Given** a repeated observation or a changed Asset since matching
**When** reconciliation is attempted
**Then** a stale match prompts review and retries do not duplicate a decision
**And** the action is audited.

### Story 8.6: Offer opt-in read-only MCP access

**Requirements:** FR-28

As a Company admin,
I want approved tools to read only data the caller may already see,
So that integration does not become a path around Company permissions.

**Acceptance Criteria:**

**Given** MCP has not been authorized for an Instance
**When** a client calls a tool
**Then** no Company resource is returned
**And** the hub explains the requested scopes before any opt-in.

**Given** an authorized caller and enabled MCP connection
**When** a read-only tool queries Assets, requests, or reports
**Then** every call verifies audience, Company binding, current role, and record-level permission through the same API query rules
**And** no tool mutates records or reveals another Company's data.

**Given** a member loses permission or the admin disconnects MCP
**When** the client tries a later call
**Then** access stops immediately even if the client holds an older token
**And** the denial or disconnect is audited without secrets.
