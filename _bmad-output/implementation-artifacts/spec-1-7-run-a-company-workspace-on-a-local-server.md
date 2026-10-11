---
title: 'Story 1.7: Run a Company workspace on a local server'
type: 'feature'
created: '2026-10-11'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '0366f74b87bb3967c42e5976a1e3c37ad4f42e07'
context:
  - '_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The local bundle starts web/API, PostgreSQL, and Keycloak, but provisioning work is process-local, no worker is deployed, Company upgrades are lazy, and health checks cannot prove readiness. A crash can lose queued work, while migration failure may appear only after traffic resumes.

**Approach:** Use one application image for separate API and worker commands, move provisioning to a PostgreSQL queue, gate readiness on catalog and active-Company migrations, and document clean install, upgrade, offline, persistence, and repair checks.

## Boundaries & Constraints

**Always:** Keep Node 24.21.0, PostgreSQL 17.11, Keycloak OIDC, TLS, and one operational database per Company. This story targets single-machine localhost access only: published services remain loopback-bound with localhost certificates, issuer, origin, and redirects. Jobs carry only an Instance ID; the worker resolves catalog routing, leases durably, retries safely, and exposes secret-free failures. Preserve `postgres-data`. Run catalog and every active Company migration before readiness. After images are cached, sign-in, administration, Audit Logs, and provisioning work without external connectivity.

**Never:** Add cloud deployment, later-feature job semantics, browser offline sync, backup/restore tooling, destructive rollback/volume deletion, or secrets in images/logs/health. Never trust payload database locators or weaken TLS, OIDC, session, CSRF, or isolation controls.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|---------------|----------------------------|----------------|
| Clean install | Valid secrets/certs; empty volume | All services become ready; sign-in and Company creation complete | Invalid configuration blocks readiness with a safe diagnostic |
| Durable work | Provisioning queued; process restarts or lease expires | One Instance/database/admin results; another worker resumes safely | Bounded retries leave inspectable status |
| Upgrade | Existing Companies/data | Catalog then active Companies migrate before readiness; data remains | Failed stage/Instance blocks API and worker without rollback |
| Offline restart | Cached images; external network disabled | Local sign-in, current records, and provisioning continue | Optional external work may pause independently |

</frozen-after-approval>

## Code Map

- `server/app/index.js` — enqueue provisioning; preserve liveness and add readiness.
- `server/platform/{catalog.js,company-db.js,jobs.js}`, `server/platform/migrations/catalog/` — durable leases/retries and pre-traffic catalog/Company migration gate.
- `server/platform/provisioning.js`, `server/worker/` — reuse idempotent activation as the catalog-routed worker handler.
- `deploy/local/{compose.yaml,Dockerfile,.env.example}` — one image, separate API/worker, health dependencies, persistent data.
- `server/tests/`, local/root documentation, `package.json` — queue, restart, migration, readiness, offline, and operator coverage.

## Tasks & Acceptance

**Execution:**
- [x] Queue/worker files — implement leased PostgreSQL provisioning jobs, bounded retry/failure state, catalog routing, and graceful shutdown; remove API-memory scheduling.
- [x] Migration/readiness files — gate API and worker on catalog plus all active-Company migrations; keep liveness separate and diagnostics safe.
- [x] Local deployment files — orchestrate migration, API, worker, PostgreSQL, and Keycloak from one image with health ordering and persistent volume.
- [x] Tests — cover enqueue idempotency, lease race/expiry, restart, exhaustion, routing, migration/data preservation, readiness, drain, and redaction; extend configured live suites.
- [x] Documentation — update clean install, offline rehearsal, upgrade boundary, health/log inspection, job repair, secret/certificate cautions, and non-destructive shutdown.

**Acceptance Criteria:**
- Given a clean server, when the bundle starts, then one image runs API and worker beside persistent PostgreSQL and local identity, becoming ready only after dependencies and migrations succeed.
- Given queued provisioning without external connectivity, when API or worker restarts, then work resumes exactly once through catalog routing while local sign-in and current records remain usable.
- Given an upgrade, when migrations succeed or fail, then data is preserved; success admits traffic, while failure blocks API/worker readiness and identifies a safe repair stage.

## Implementation Notes

- Replaced API-process scheduling with a catalog-backed queue. Reservations and Instance-ID-only jobs commit atomically; leases use skip-locked acquisition, expiry recovery, heartbeat renewal, bounded backoff, stable failure codes, and a reset retry budget for manual repair.
- Added a separately runnable worker, startup migration/readiness gate, and Compose ordering for PostgreSQL, Keycloak, catalog/active-Company migration, API, and worker while preserving the named data volume and loopback-only exposure.
- Added executable contract coverage for every I/O matrix row plus queue concurrency, lease renewal, graceful drain, safe diagnostics, migration ordering, and deployment wiring. The configured live PostgreSQL and Keycloak suites remain release-environment checks because their disposable endpoints and test secrets were unavailable in this session.
- Verification: `npm test` 68/68, `npm run test:server` 91/91, `npm run build` passed, and Compose validation with `deploy/local/.env.example` passed. The live PostgreSQL/Keycloak commands stop at the documented missing `TEST_DATABASE_URL` prerequisite on this host.

## Spec Change Log

## Review Triage Log

| ID | Layer | Verdict | Route | Evidence |
|---|---|---|---|---|
| B1 | blind-hunter | medium | patch | Expired `running` rows are leaseable without an attempts guard, so repeated worker loss can exceed `max_attempts`. |
| B2 | blind-hunter | medium | patch | With no active Company, readiness never touches `CompanyDatabases.admin`; an unreachable provisioner can pass clean-install readiness. |
| B3 | blind-hunter | medium | patch | `enqueue` promotes `retry` to immediately available `queued`, so repeated create/retry calls bypass backoff. |
| B4 | blind-hunter | medium | patch | `Provisioning.resume` sets the Instance to `failed` on each attempt while the queue may still be in `retry`; the UI stops polling on `failed`. |
| B5 | blind-hunter | low | patch | `processProvisioningJob` returns success even when lease-token-protected `complete` returns false. |
| B6 | blind-hunter | medium | patch | A transient heartbeat failure remains in `renewalError` after a later successful renewal and converts successful provisioning into a retry. |
| B7 | blind-hunter | medium | patch | API and worker identity `fetch` calls have no abort timeout, so startup and readiness requests can hang indefinitely. |
| B8 | blind-hunter | medium | patch | Migration 006 creates an empty queue and leaves pre-upgrade pending Instances without resumable work until a user retries. |
| B9 | blind-hunter | false | reject | Runtime construction uses the fixed five-attempt policy; no reachable configuration-change path relies on conflict updating `max_attempts`. |
| B10 | blind-hunter | false | reject | Installation instructions require independent hex secrets specifically to keep interpolated PostgreSQL URLs parseable. |
| B11 | blind-hunter | medium | patch | Compose has no worker `stop_grace_period`, so its default timeout can kill a legitimately draining job. |
| B12 | blind-hunter | false | reject | The acceptance contract gates startup/readiness; it does not require the directly published API to stop serving or the worker to stop leasing after a later transient dependency failure. |
| B13 | blind-hunter | false | reject | The implementation notes and recorded verification explicitly say the live PostgreSQL/Keycloak suites were not executed; the Verification section lists configured commands, not session results. |
| B14 | blind-hunter | low | patch | The spec is `in-review` while sprint tracking still reports Story 1.7 as `in-progress`. |
| E1 | edge-case-hunter | medium | patch | Same verified expired-lease retry-bound defect as B1. |
| E2 | edge-case-hunter | low | patch | Same verified ignored-completion result as B5. |
| E3 | edge-case-hunter | false | reject | Reachable errors supply stable application or PostgreSQL codes; initialization errors are normalized to `INITIALIZATION_FAILED` before the worker persists them. |
| E4 | edge-case-hunter | false | reject | Production `main` always injects readiness; the optional fallback is used only by isolated app test harnesses. |
| E5 | edge-case-hunter | medium | patch | Same verified unbounded API identity probe as B7. |
| E6 | edge-case-hunter | medium | patch | Same verified unbounded worker identity probe as B7. |
| E7 | edge-case-hunter | false | reject | Production and live-suite callers inject `provisioningJobs`; omission is limited to harnesses that do not exercise successful Company creation. |
| V1 | verification-gap | medium | patch | Pre-verified: no HTTP-boundary test covers API/worker liveness, readiness 200/503 mapping, safe diagnostics, or unknown routes used by Compose. |
| V2 | verification-gap | medium | patch | Same verified expired-lease retry-bound defect as B1; existing integration coverage expires only a pre-limit attempt. |

## Design Notes

Provisioning is the only current asynchronous business operation, so it becomes the first durable job. The API records the idempotent reservation and enqueues its Instance ID; the worker leases it, reloads the catalog Instance, and calls existing activation. Future Company outbox producers remain later work.

Keep `GET /api/v1/health` as liveness. Readiness requires PostgreSQL, migrations, and local identity; worker health requires database access and the same gate. Job failures stay inspectable without payloads or credentials.

## Verification

**Commands:**
- `npm test && npm run test:server && npm run build` — unit/UI/server/build pass.
- `docker compose --env-file deploy/local/.env.example -f deploy/local/compose.yaml config --quiet` — Compose validates.
- `npm run test:integration` — configured PostgreSQL proves queue concurrency/restart, routing, migrations, and data preservation.
- `npm run test:keycloak` — configured local OIDC proves offline-capable sign-in/recovery.
- Documented Compose smoke/upgrade/offline rehearsal — health, persistence, failure blocking, and recovery pass without deleting volumes.
