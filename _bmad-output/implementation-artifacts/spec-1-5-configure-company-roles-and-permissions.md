---
title: 'Story 1.5: Configure Company roles and permissions'
type: 'feature'
created: '2026-09-27'
status: 'done'
route: 'dispatch'
story_key: '1-5-configure-company-roles-and-permissions'
baseline_commit: 'b601ded14f4c30a6ccc915b5ac86a2542d047cff'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Company authorization is limited to one hard-coded `company_admin` or `employee` value, so admins cannot inspect the five promised defaults, tailor grants, create Company-specific roles, or give a member multiple responsibilities.

**Approach:** Store permission metadata, editable built-in/custom roles, role grants, and member-role assignments inside each Company database. Resolve effective grants on every API request and add an accessible Administration role editor that makes data-access versus action grants explicit.

## Boundaries & Constraints

**Always:** Seed Employee, Manager, Finance, Asset steward, and Company admin with defaults matching the Epic 1 responsibilities; keep built-in identity/name stable while allowing grant edits; restrict custom roles to the current Company and known permission catalog; support multiple roles per member; use versioned writes and atomic audit records with before/after effective grants; re-read grants on every request; preserve one active verified effective admin and recovery path.

**Never:** Trust provider claims, navigation visibility, session-cached grants, or caller-supplied Company/database identifiers. Never reveal target metadata before authorization, edit old migrations, weaken invitation/deactivation/recovery behavior, delete or rename built-in roles, or add custom permission definitions, role deletion, Company settings, workflow editing, or future inventory/request screens.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Inspect | Authorized admin opens Roles | Five defaults, custom roles, permission kind/description, effective grants, and member assignments are shown | Loading, empty-custom-role, and recoverable service states disclose no foreign data |
| Configure | Admin edits grants, creates a named custom role, or replaces a member's role set with a current version | One Company transaction commits the change and audit; the next API access uses the new effective union | Reject unknown grants, duplicate names/assignments, empty role set, stale versions, and invalid fields without partial writes |
| Revoke | A grant is removed while the member keeps an active session | The same session loses navigation/direct API access on its next request | Return neutral `ACCESS_DENIED` without record metadata |
| Protect continuity | Change would remove the final effective admin or recovery path | Nothing commits | Return stable repair guidance and audit a sanitized denied outcome |

</frozen-after-approval>

## Code Map

- `server/platform/migrations/company/005-roles-permissions.sql`, `server/platform/company-db.js` -- add/backfill Company-local permission, role, grant, and member-role tables; register migration and least-privilege runtime reads.
- `server/app/authorization.js`, `server/app/instance-context.js` -- replace the static role map with request-time effective grants and reusable permission/ownership/assigned-task checks; keep identity-only sessions.
- `server/app/administration.js`, `server/app/index.js` -- add guarded role catalog, built-in grant replacement, custom-role creation, and versioned member-role replacement commands; reuse locked continuity, CSRF, audit, and stable-error patterns.
- `src/features/administration-members.jsx`, `src/features/administration-roles.jsx`, `src/features/workspace-shell.jsx`, `src/styles/global.css` -- compose member and role administration; reuse accessible dialog, focus, stale-write, responsive list, and status patterns; do not extend the obsolete prototype `App`.
- `server/tests/{administration,identity,request-edges,isolation.integration}.test.js`, `src/features/{administration-roles,workspace-shell}.test.jsx` -- cover domain, HTTP, isolation/migration, request-time revocation, neutral denial, and accessible UI contracts.

## Tasks & Acceptance

**Execution:**
- [x] `server/platform/migrations/company/005-roles-permissions.sql`, `server/platform/company-db.js` -- create the normalized model, seed five built-ins and categorized grants, backfill existing admin/employee membership idempotently, and preserve runtime least privilege.
- [x] `server/app/authorization.js`, `server/app/instance-context.js` -- calculate effective grant unions from the current Company on each request and expose fail-closed permission/subject checks.
- [x] `server/app/administration.js`, `server/app/index.js` -- implement list/create/edit/assign APIs with validation, locking, optimistic versions, continuity enforcement, neutral denial, and committed/denied audit details.
- [x] `src/features/*`, `src/styles/global.css` -- deliver keyboard-accessible role/grant inspection, custom-role creation, built-in/custom grant editing, and member multi-role assignment with explicit save, stale reload, repair, and responsive states.
- [x] Server, integration, and UI tests -- exercise every matrix row plus Company isolation, provider-claim non-bypass, migration/backfill/idempotence, concurrency, audit redaction, and focus/error semantics.

**Acceptance Criteria:**
- Given a newly activated Company, when its admin opens role settings, then all five built-ins and their effective grants are visible and each grant clearly identifies data access or an action.
- Given an authorized admin, when they edit a built-in, create a custom role, or replace a member's roles, then only that Company changes, the audit and versioned mutation are atomic, and the new effective grants apply on the next API access.
- Given a member lacks a required grant or assigned/owned subject relationship, when navigation or a direct API is attempted, then it is hidden or neutrally denied before metadata lookup, regardless of provider claims.
- Given a role or assignment change would remove the last effective administrator or recovery path, when submitted, then it is rejected with a repair action and an attributable sanitized denied audit record.

## Implementation Notes

- Added Company schema v5 with a categorized permission catalog, five stable built-in role IDs, editable role grants, many-to-many member assignments, and backfill from existing scalar roles. New provisioned admins and accepted invitees receive normalized assignments.
- Authorization derives effective grants from Company tables on each request; sessions continue to hold identity rather than permission snapshots. Administration commands serialize role and member changes, enforce optimistic versions and final-admin/recovery continuity, and audit committed and attributable denied changes with sanitized before/proposed grant context.
- The Administration screen now separates built-in and custom roles, shows effective member grants, and supports explicit grant and assignment saves. Server and rendered UI tests cover the matrix; live PostgreSQL and Keycloak runs require a disposable `TEST_DATABASE_URL` that is not configured here.
- Review fixes cast seeded role IDs explicitly, prevent retry backfill from recreating removed assignments, bump affected member versions when grants change, and keep dirty editor choices visible across reloads. Member lists display normalized roles, self-revocation moves to a permitted task, and field errors identify a repair target.

## Spec Change Log

## Review Triage Log

| Finding | Layer | Verdict | Route | Evidence |
|---|---|---|---|---|
| EC-01 | edge | high | patch | Migration selects text UUIDs from `VALUES` into `role_permissions.role_id`; PostgreSQL needs an explicit UUID cast. |
| EC-02 | edge | medium | patch | `requireOwnedOrAssigned` reads `member.id` without checking a missing member, replacing neutral denial with a TypeError. |
| EC-03 | edge | medium | patch | Role editor resets dirty grants when a catalog reload changes the role version. Preserve pending input and expose a conflict action. |
| EC-04 | edge | medium | patch | Member editor likewise resets dirty role selections on catalog reload. |
| EC-05 | edge | medium | patch | Denied audit may store arbitrary unvalidated grant strings through `safeGrantList`; limit proposed details to validated catalog keys. |
| BH-01 | blind | high | patch | `safeLanding` ignores an available Administration destination, so a `company:admin`-only member cannot open any workspace section. |
| BH-02 | blind | false | reject | A request authorized before grant revocation is already in flight; the next request re-reads effective grants via `instanceContext`, satisfying next-access revocation. |
| BH-03 | blind | high | patch | `initialize` reapplies migration SQL; unconditional scalar-role backfill can recreate a removed role assignment on retry. Guard backfill by schema version. |
| BH-04 | blind | medium | patch | Member list still displays the legacy scalar role even after multi-role assignment; show current role names from `member_roles`. |
| BH-05 | blind | medium | patch | Role-grant replacement changes an assignee's effective access but leaves their member version unchanged, so the assignment editor cannot detect its stale effective-grant view. |
| BH-06 | blind | medium | patch | Reload after another save resets dirty selections in unrelated role and member cards; same root cause as EC-03/04. |
| BH-07 | blind | medium | patch | Self-revocation can commit and make the following role-list reload return 403; the UI must transition to the newly permitted workspace destination. |
| BH-08 | blind | low | patch | `requests:own` is categorized as data access but described as both viewing and managing; correct the permission description. |
| BH-09 | blind | low | reject | Role-grant audit snapshots include unaffected members, but first-release Company sizes are small and a partial snapshot adds query and audit complexity without a demonstrated everyday failure. |
| BH-10 | blind | medium | patch | Role form errors are general alerts with no field association or focus repair, despite text claiming fields are highlighted. |
| VG-01 | verification-gap | medium | patch | New role HTTP routes lack direct employee-session denial assertions; command and UI tests do not exercise their route guards. |
| VG-02 | verification-gap | medium | patch | Existing PostgreSQL integration changes `member_roles` directly; it never connects a saved role-grant command to the next session request. |
| VG-03 | verification-gap | medium | patch | Rendered role-editor test saves an unchanged grant set, so checkbox editing can regress undetected. |

## Design Notes

Effective access is the union of grants from all active member-role assignments. Role IDs and permission keys are stable; custom-role names are Company-unique case-insensitively. Authorization reads Company data per request and never writes grants into catalog sessions. Existing `company_admin` and `employee` values are compatibility input only for migration/backfill, not the new authority source.

## Verification

**Commands:**
- `npm test` -- unit and rendered role-administration/navigation tests pass.
- `npm run test:server` -- authorization, continuity, audit, validation, and HTTP contracts pass.
- `npm run test:integration` -- PostgreSQL v4-to-v5 migration, isolation, concurrency, and runtime privileges pass when the disposable database is configured.
- `npm run test:keycloak` -- provider claims cannot bypass Company grants when the disposable identity environment is configured.
- `npm run build` -- the production frontend compiles.

**Latest local results (2026-09-27):** `npm test` passed (20 unit, 37 UI); `npm run test:server` passed (61); `npm run build` passed. `npm run test:integration` and `npm run test:keycloak` stopped at their setup assertions because `TEST_DATABASE_URL` is absent; their database and identity paths remain unexecuted in this environment.
