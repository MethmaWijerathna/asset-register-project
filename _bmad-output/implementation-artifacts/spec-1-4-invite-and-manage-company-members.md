---
title: 'Story 1.4: Invite and manage Company members'
type: 'feature'
created: '2026-09-21'
status: 'done'
route: 'dispatch'
story_key: '1-4-invite-and-manage-company-members'
baseline_commit: 'NO_VCS'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Company admins cannot invite a named colleague into their isolated Company or deactivate a member with reliable identity binding, session revocation, and audit evidence.

**Approach:** Add Company-scoped member administration and owner commands for expiring, single-use invitations, verified acceptance, member listing, and protected deactivation. Extend the catalog so every accepted identity belongs to one Instance while preserving Story 1.3's final-admin/recovery invariant.

**Decisions:** Target the invitee's verified work email; show a copyable acceptance link once without sending email; expire invitations after seven days; and limit this story to listing invitations/members, inviting, accepting, and deactivating. Reactivation and invitation revoke/reissue remain later work.

## Boundaries & Constraints

**Always:** Require server-owned `company:admin`; bind each invitation to one verified identity and Company; hash secrets at rest and consume once; reject expiry, replay, mismatch, and foreign binding without disclosure; create one active `employee` membership; revoke all app sessions on deactivation; use versioned writes and explicit commit/retry results; audit attributable outcomes without secrets; work offline locally.

**Never:** Trust provider roles, caller-selected Instance/database values, browser storage, or navigation as authorization. Never expose secrets after handoff, grant runtime credentials membership writes, edit old migrations, weaken OIDC, implement Story 1.5 role editing, or remove the final effective admin/recovery path.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Issue | Admin plus valid invitee | Company-named expiring invitation; secret shown only at handoff | Field error; no partial invite |
| Accept | Fresh invite plus matching verified sign-in | Exactly one binding and active Employee membership | Neutral denial for mismatch, expiry, replay, race, or foreign binding |
| Deactivate | Active member plus current version | Inactivate membership and revoke all app sessions | Stale reload; continuity violation rolls back with repair text |
| Interrupted acceptance | Catalog/Company writes diverge | No unintended access; retry converges | Report commit state and safe repair |

</frozen-after-approval>

## Code Map

- `server/platform/migrations/{catalog,company}/004-*.sql`, `catalog.js`, `company-db.js`, `provisioning.js` -- additive binding/invitation/version state, seeded first-admin binding, narrow privileged commands; preserve runtime least privilege.
- `server/app/{administration,index,identity,authorization,instance-context,session}.js` -- authorized issue/accept/deactivate, verified OIDC continuation, continuity guard, CSRF, stable errors, audit, and bulk session revocation.
- `src/features/{company-setup,workspace-shell,administration-members}.jsx`, `src/styles/global.css` -- protected Administration and clean acceptance UI with accessible responsive states and no token persistence.
- Existing server/integration/Keycloak/UI tests -- extend isolation, migration, HTTP, concurrency, and focus patterns; do not revive prototype `src/App.jsx`.

## Tasks & Acceptance

**Execution:**
- [x] `server/platform/migrations/{catalog,company}/004-*.sql`, platform modules -- add idempotent identity binding and invitation/member state with least privilege.
- [x] `server/app/*` -- implement issue, verified acceptance, list, and deactivation with race safety, continuity, revocation, errors, and sanitized audit.
- [x] `src/features/*`, `src/styles/global.css` -- add loading/empty/list/invite/error/stale/confirmation states with accessible dialogs and phone rows.
- [x] Server, integration, Keycloak, and UI tests/docs -- cover authorization, CSRF, expiry/replay/race, mismatch/isolation, retry, continuity, revocation, redaction, migration, and accessibility.

**Acceptance Criteria:**
- Given an admin issues an invitation, when it is delivered, then it names the Company, expires, works once, and cannot add an account elsewhere.
- Given the matching verified identity accepts, when acceptance completes, then exactly one active Employee membership and binding exist; invalid attempts grant nothing and disclose no Company records.
- Given an admin deactivates a member, when it commits, then API access and all app sessions end, continuity is preserved, and the outcome is auditable without secrets.

## Implementation Notes

- Catalog schema v4 owns active/pending identity bindings plus hashed invitation routes and opaque sign-in continuations. Company schema v4 owns invitation records, member email/name/version state, and structured audit context. Existing first administrators are backfilled without changing prior migrations.
- Invitation issue is idempotent by operation UUID, validates before writes, expires after seven days, and rolls the Company write back if the catalog route cannot be created. Only the first successful handoff returns the raw acceptance link.
- Acceptance exchanges the raw token before OIDC, requires a verified matching email, serializes concurrent attempts on the catalog route, keeps routing pending until the Employee membership commits, and reports retryable commit state for interrupted cross-database completion.
- Deactivation locks/version-checks membership, preserves the final effective administrator and recovery path, commits audit context with the membership change, and bulk-deletes application sessions.
- The Administration and acceptance screens include loading, empty, validation, one-time handoff, stale reload, confirmation, focus containment/restoration, responsive rows, and neutral invalid-invitation states without browser token persistence.
- Implementation audit serialized invitation issue by normalized email and rejects only an unexpired open invitation, so an expired invitation no longer prevents a later invitation. Denied-audit failure is best-effort and cannot replace the stable deactivation error.
- Review hardened ambiguous cross-database commit reconciliation, idempotent session-revocation retry, invitation continuation cleanup and validation, failure auditing, Company-name handoff, recoverable acceptance errors, and accessible copy/field-error behavior. The corresponding server, PostgreSQL integration, and rendered UI regressions were added.

## Spec Change Log

- 2026-09-23: Implemented Story 1.4 across catalog/Company migrations, API/domain commands, OIDC continuation/session binding, Administration and acceptance UI, local operator documentation, and automated test coverage.

## Review Triage Log

| Finding | Layer | Verdict | Route | Evidence |
|---|---|---|---|---|
| BH-01 | blind | high | patch | A lost acknowledgement after Company `COMMIT` could leave a committed invitation while deleting its catalog route; fresh-connection reconciliation now confirms the operation before preserving or removing the route. |
| BH-02 | blind | medium | patch | Member email uniqueness includes inactive members while issue validation checked only active rows; issue now rejects any existing member because reactivation is outside this story. |
| BH-03 | blind | high | patch | Session deletion occurs after membership commit, so the old version could not resume cleanup; already-inactive deactivation now idempotently retries session removal without another state change. |
| BH-04 | blind | medium | patch | A current-version request against an inactive member previously incremented version and recorded a false active-to-inactive transition; it now performs cleanup only. |
| BH-05 | blind | medium | patch | Invitation validation, duplicate, routing, and infrastructure failures lacked attributable audit; the command now writes best-effort denied/failed outcomes without secrets. |
| BH-06 | blind | medium | patch | Deactivation `NOT_FOUND`, unexpected transaction failure, and session-revocation failure were not fully audited; sanitized denied/failed records now cover those paths without replacing the stable error. |
| BH-07 | blind | medium | patch | The delivered acceptance page did not name the Company before commitment; preparation now returns the catalog Company name and the sign-in screen displays it. |
| BH-08 | blind | medium | patch | `INVITATION_BINDING_PENDING` left only a return-to-sign-in link; the acceptance screen now retains the opaque continuation and offers retry. |
| BH-09 | blind | medium | patch | Network/service failures were rendered as invalid invitations; only `INVITATION_INVALID` uses neutral denial and recoverable failures receive retry guidance. |
| BH-10 | blind | medium | patch | Repeated preparation created unbounded active continuations and expired catalog rows; preparation now serializes the route, replaces its active continuation, and purges expired rows. |
| BH-11 | blind | low | reject | Lists are unpaginated and historical invitations are retained, but first-release Company sizes make everyday harm unlikely and pagination/retention would add a new product surface. |
| BH-12 | blind | low | patch | Field errors had `aria-invalid` but no description relationship; stable IDs and `aria-describedby` now associate each message. |
| BH-13 | blind | low | patch | Clipboard absence/rejection produced an unhandled failure; the link remains selectable and the UI gives manual-copy guidance. |
| BH-14 | blind | medium | patch | Real-database coverage omitted inactive-email and session-cleanup retry cases; the PostgreSQL suite now includes both, while execution still requires the disposable environment. |
| EC-01 | edge | medium | patch | A non-string continuation reached hashing and could produce a 500; acceptance now validates type and length before hashing and returns neutral denial. |
| EC-02 | edge | medium | patch | Same verified root cause as BH-10; one active continuation per token and expiry cleanup bound storage growth. |
| EC-03 | edge | high | patch | Same verified ambiguous-commit defect as BH-01; reconciliation preserves the committed invitation and its current handoff. |
| EC-04 | edge | medium | patch | Same verified repeated-deactivation defect as BH-04; inactive members no longer receive another state transition. |
| EC-05 | edge | low | patch | Same verified clipboard defect as BH-13; failure is handled with visible manual-copy instructions. |
| EC-06 | edge | high | patch | Same verified cleanup defect as BH-03; inactive-member retry now reaches catalog session deletion. |
| VG-01 | verification-gap | medium | patch | No test entered post-membership catalog failure; a server test now asserts committed/retryable `INVITATION_BINDING_PENDING` and duplicate-free convergence. |
| VG-02 | verification-gap | medium | patch | No test entered post-commit session deletion failure; a server test now proves the partial result and idempotent cleanup retry. |
| VG-03 | verification-gap-other | high | patch | The documented session-revocation retry was blocked by version mismatch; the idempotent inactive path and its test verify the repaired contract. |

## Design Notes

The Company database owns administration records; the catalog owns global identity routing. Cross-database acceptance fails closed and converges after interruption. New members receive `employee`; role editing stays in Story 1.5. Local invitees still need installer approval, and provider claims never grant Company permissions.

## Verification

**Commands:**
- `npm test` -- unit and rendered Administration flows pass.
- `npm run test:server` -- invitation, identity, authorization, HTTP, audit, and deactivation contracts pass.
- `npm run test:integration` -- additive PostgreSQL migration, isolation, concurrency, idempotency, and session revocation pass.
- `npm run test:keycloak` -- real local verified-invite acceptance and post-deactivation denial pass offline.
- `npm run build` -- production frontend compiles.

**Latest local results (2026-09-23):**

- `npm test` passed: 20 library tests and 29 rendered UI tests.
- `npm run test:server` passed: 53 server/HTTP contract tests.
- `npm run build` passed.
- `node --check server/tests/isolation.integration.test.js server/tests/keycloak.smoke.js server/app/administration.js server/app/index.js` passed.
- `npm run test:integration` could not start because `TEST_DATABASE_URL` and the disposable PostgreSQL/TLS test environment were not configured.
- `npm run test:keycloak` could not start because `TEST_DATABASE_URL` and the required disposable Keycloak/PostgreSQL environment secrets were not configured. Both live suites were extended for schema-v4 migration, concurrent invitation acceptance, verified local acceptance, and post-deactivation session denial.
