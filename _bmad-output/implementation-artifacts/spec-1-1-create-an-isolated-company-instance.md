---
title: 'Story 1.1: Create an isolated Company Instance'
type: feature
created: '2026-09-14'
status: done
baseline_commit: NO_VCS
route: dispatch
story_key: 1-1-create-an-isolated-company-instance
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Registration currently sets a browser flag and opens shared sample data. It creates neither a verified administrator nor an isolated Company.

**Approach:** Add the Node API, identity boundary, PostgreSQL catalog, and resumable Company provisioning behind a real registration screen. A verified first admin receives one Company database and a server-bound session.

## Boundaries & Constraints

**Always:** Retain React. Use a separate PostgreSQL database for each Company's operational data. Bind an OIDC issuer/subject to at most one Company in the catalog. Resolve database access exclusively through verified server sessions and catalog mappings. Validate OIDC issuer, audience, signature, state, nonce, and PKCE. Use rotated HttpOnly cookies, secure transport, and CSRF protection. Keep core local identity operation independent of internet access after installation. Preserve a verified local administrator recovery path.

**Never:** Accept browser-selected database locators, credentials in localStorage, or provider roles as Company permissions. Do not migrate/delete existing browser records, implement later inventory stories, activate external connectors, or deploy to cloud accounts. Existing sample records must not appear as the newly provisioned Company's data.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| First signup | Verified unbound identity, valid Company name | One active Company and first admin | Field errors preserve Company name |
| Retry | Same identity and provisioning operation | Resume same pending/failed/active Instance | Stable status and safe retry |
| Partial failure | Database created but activation interrupted | Resume migrations/admin creation without duplicates | Failed state; no operational access |
| Existing binding | Identity belongs to another Instance | Refuse create/join | Neutral denial without other Company details |
| Forged routing | Another Instance ID or database name supplied | Deny and audit in caller's scope | No target metadata or connection |
| Unverified identity | Incomplete verification or invalid callback | No Company provisioning | Actionable verification/sign-in response |

**Approved decision (2026-09-14):** The installer verifies and approves the first administrator locally, without requiring internet or asserting email ownership. Preserve an installer-assisted local recovery path. The user approved this decision and continued implementation.

</frozen-after-approval>

## Code Map

- `src/App.jsx`: `Login` toggles a fake registration form; `App` trusts `assetflowAuth` and opens seeded Northstar records. Replace the production entry boundary; preserve the prototype without treating it as Company data.
- `src/hooks/useAssetStore.js`: browser-only `loadStore`/`saveStore`; preserve stored content and existing lifecycle behavior, and do not use these as Company persistence.
- `src/components/ui.jsx`, `src/styles/global.css`: reuse form, card, branding, and responsive visual conventions.
- `src/lib/lifecycle.js`, `src/lib/lifecycle.test.js`: existing lifecycle logic and regression checks; outside this story's migration scope.
- `package.json`: React/Vite only; no server, identity integration, database driver, or API tests. Installed Node is 20.14.0; architecture targets Node 24. No Git repository is present.

## Tasks & Acceptance

**Execution:**
- [x] `package.json`, `.node-version`, `deploy/local/compose.yaml`, `deploy/local/.env.example` — pin supported Node 24 tooling and PostgreSQL 17 development services; provide local OIDC wiring and document required secrets without storing them.
- [x] `server/platform/migrations/catalog/001-instances.sql`, `server/platform/migrations/company/001-administration.sql` — introduce unique identity binding, provisioning operation/state, Company membership, schema version, and audit persistence.
- [x] `server/platform/catalog.js`, `server/platform/company-db.js`, `server/platform/provisioning.js` — reserve a stable server-generated database locator, serialize concurrent retries, provision outside the catalog transaction, and resume idempotent Company initialization before activation. Use restricted runtime credentials and bounded connection pools.
- [x] `server/app/identity.js`, `server/app/session.js` — implement standards-based OIDC and server-held sessions, applying the resolved local verification/recovery decision; invalidate unsuccessful/replayed callbacks.
- [x] `server/app/instance-context.js`, `server/platform/audit.js` — enforce active membership and catalog binding on each request; reject routing overrides and record attributable denials without secrets.
- [x] `server/app/index.js` — expose `/api/v1` identity, provisioning, status, retry, and current-workspace endpoints with validation, CSRF protection, stable error codes, and commit-state responses.
- [x] `src/features/company-setup.jsx`, `src/lib/api.js`, `src/App.jsx`, `src/styles/global.css`, `vite.config.js` — implement Company naming, verification handoff, pending/failed/retry states, and authenticated empty workspace; preserve entered values and accessible error/focus behavior.
- [x] `server/tests/provisioning.test.js`, `server/tests/identity.test.js`, `server/tests/isolation.integration.test.js` — cover matrix cases, concurrency, callback replay, CSRF, expired sessions, restart recovery, and actual two-database isolation.
- [x] `deploy/local/README.md` — document local installation, verification/recovery, offline rehearsal, migration startup, and test commands; separate tested results from environment limitations.

**Acceptance Criteria:**
- Given an installed local stack without internet, when the first admin completes configured verification and signup, then exactly one active Company database and verified admin exist and local sign-in remains available.
- Given concurrent retries or failures at each provisioning stage, when the attempt resumes, then it retains the original database and first-admin identity and exposes an accurate pending, failed, or active state.
- Given an identity bound to another Company, when creation or joining is attempted, then the server denies it without disclosing that Company's records or account details.
- Given an authenticated admin supplying a foreign Instance or database, when any protected endpoint executes, then it denies and audits the attempt without querying the foreign database.

## Implementation Notes

- Implemented an Express 5 API, PostgreSQL catalog plus per-Company databases, Keycloak 26.7.3 local OIDC, server-held sessions, CSRF enforcement, idempotent provisioning, restricted runtime roles, installer recovery tooling, and an empty Company setup UI.
- The installer-controlled `local_approved` claim is admin-only and does not assert email ownership. Invalid callbacks are consumed without revoking a valid application session.
- Provisioning uses a durable catalog reservation and PostgreSQL advisory lock. Database creation, role creation, Company migration, first-admin creation, audit, retry, and activation are idempotent; no repair path drops a Company database.
- Review fixes added canonical origin validation, loopback host defaults, session cleanup, malformed-input guards, routing-key normalization, bounded runtime release safety, sequential polling, stale-error cleanup, active-result handling, draft cleanup, defensive API parsing, and focused contract tests.
- No VCS was available. Review used the saved pre-story snapshot at `baseline_commit: NO_VCS` and a generated unified diff. Local `.env`, generated TLS keys, dependencies, and build output remain ignored.

## Spec Change Log

## Review Triage Log

| Reviewer finding | Verdict and evidence |
| --- | --- |
| `.env.example` absent from diff | false — `deploy/local/.env.example` exists; the first best-effort diff omitted this hidden file and the corrected diff includes it. |
| Invalid callback revokes an existing session | medium — verified in `identity.callback`; patched by rotating only after full callback validation and covered by integration. |
| Expired session rows accumulate | low — verified; patched with expiry cleanup during issue and failed lookup. |
| Anonymous OIDC starts are unlimited | low — reachable only on the default loopback/local boundary, attempts expire and are cleaned, and adding distributed rate-limit state would exceed the demonstrated risk; rejected. |
| Provisioning job errors are silently discarded | low — verified for failures before a stable provisioning result; patched with a sanitized server diagnostic. |
| `/health` can claim dependency readiness | false — the endpoint is a process liveness response and makes no readiness claim. |
| Host execution binds every interface | medium — verified; patched with a loopback default and explicit Compose override. |
| Company names accept controls/newlines | medium — verified; patched with control rejection and space normalization plus tests. |
| Polling continues after session expiry | medium — verified; patched by keying polling to the live session and cancelling on cleanup. |
| Poll recovery leaves stale errors | low — verified; patched by clearing the error after a successful status/workspace response. |
| Logout leaves another admin's Company draft | medium — verified; patched by clearing Company name and operation draft on logout and activation. |
| Browser API assumes JSON | medium — verified; patched with defensive parsing and a stable service error test. |
| Setup state machine lacks component tests | low — the critical browser client contract now has focused tests and server/real-provider flows are executable; adding a new DOM test stack for remaining presentation branches is disproportionate to this residual risk; rejected. |
| Catalog stores runtime database passwords in plaintext | low — real within a compromised platform catalog, but the catalog/provisioner is already the trusted cross-Company routing authority and the architecture does not claim isolation after platform-secret compromise; key management needs a separate explicit design; rejected. |
| Callback without a valid attempt signs out user | medium — duplicate of the verified callback finding; patched and tested. |
| Non-canonical `APP_ORIGIN` breaks callback/CSRF URLs | medium — verified; patched with canonical HTTPS-origin validation and documented. |
| Retry accepts JSON `null` and throws | low — verified; patched with stable object-body validation and HTTP coverage. |
| Equal-character/different-byte CSRF input throws | medium — verified; patched by comparing buffer byte lengths and tested. |
| Session expiry cleanup is missing | low — duplicate verified finding; patched. |
| Company control characters reach PostgreSQL | medium — duplicate verified finding; patched and tested. |
| Failed runtime pool shutdown leaks capacity | medium — verified in the release path; patched with nested `finally`, with admission/error cleanup integration coverage. |
| Pending polling continues after session loss | medium — duplicate verified finding; patched. |
| Slow polling creates overlapping requests | low — verified; patched with settle-before-reschedule polling. |
| Already-active create response stalls setup | low — verified; patched by opening the workspace immediately. |
| Field validation focus is overwritten by alert focus | low — verified; patched by suppressing alert focus while a field error exists. |
| Non-JSON API errors leak parser failures | medium — duplicate verified finding; patched and tested. |
| Hyphen/bracket routing selector keys bypass denial | medium — verified; patched through normalized selector matching and tested. |
| `.env.example` is absent from delivered change | false — duplicate staging artifact; file exists and is documented. |
| Not every SQL statement has an injected failure test | false — the acceptance criterion's durable provisioning stages are reservation, initialization, and activation; tests cover those stages plus database/role partial creation and transactional rollback behavior. |
| Browser client CSRF propagation is untested | medium — pre-verified gap; patched with `src/lib/api.test.js`. |
| `/session` provisioning contract is under-asserted | medium — pre-verified gap; patched with pending, failed, and active response assertions. |
| Retry HTTP route is untested | medium — pre-verified gap; patched with valid, malformed, foreign-operation, and eventual-active assertions. |
| Runtime connection cap lacks concurrency coverage | medium — pre-verified gap; patched with five-admit/sixth-waits and error-cleanup integration coverage. |
| Real Keycloak smoke is omitted from release verification | medium — pre-verified gap; patched in the verification guide and rerun successfully on the offline-only network. |

## Design Notes

Database creation cannot share an atomic transaction with catalog activation. Reserve durable identity/operation ownership first; use a deterministic database name and idempotent migrations/member insertion, then activate only after Company initialization succeeds. Never drop an existing database to recover a failed attempt. Provider/framework selection is an implementation decision after verification semantics are resolved.

## Verification

- `npm test` — existing lifecycle regressions pass.
- `npm run build` — frontend compiles.
- `npm run test:server` — new identity/provisioning unit checks pass.
- `npm run test:integration` — real PostgreSQL and local identity tests establish isolation, restart recovery, and offline signup/sign-in.
- Browser rehearsal — registration, field errors, pending/retry, refresh, and empty Company workspace work by keyboard and at narrow widths.
- Verified on Node 24.21.0: 16 browser/lifecycle tests, 6 server tests, 9 real PostgreSQL/signed-OIDC tests, the Vite production build, and the actual Keycloak smoke all pass. The Keycloak smoke also passes on an internal-only Docker network with no external route. No browser was connected for an interactive narrow-width layout rehearsal; the operator checklist remains in `deploy/local/README.md`. Existing browser storage was not modified.

