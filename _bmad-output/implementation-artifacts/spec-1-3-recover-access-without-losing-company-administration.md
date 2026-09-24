---
title: 'Story 1.3: Recover access without losing Company administration'
type: 'feature'
created: '2026-09-20'
status: 'done'
route: 'dispatch'
story_key: '1-3-recover-access-without-losing-company-administration'
baseline_commit: 'NO_VCS'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A local member who loses their Keycloak credential currently needs an unbounded manual reset, while future member, role, and sign-in changes have no shared protection against removing the final effective administrator or recovery path.

**Approach:** Extend the previously approved installer-assisted local recovery boundary with verified, short-lived, single-use proof, a member-facing credential-reset flow, complete provider/application session revocation, and an administration safety invariant reusable by later stories. Hosted/federated identities remain provider-owned and are directed to configured provider recovery.

## Boundaries & Constraints

**Always:** Keep recovery offline-capable for the local stack; preserve the immutable OIDC issuer/subject and Company binding; hash recovery proof at rest and expose it only once; expire it after 15 minutes and consume it atomically once; apply the configured Keycloak password policy; revoke provider sessions, application sessions, and pending sign-in attempts; audit committed and attributable failed/blocked outcomes without credentials, proof, or tokens. Evaluate the final-admin rule against active, verified membership, effective `company:admin`, and a working recovery method, with a precise repair code.

**Never:** Put installer credentials, recovery proof, passwords, or bearer tokens in browser storage, logs, audit, URLs after initial handoff, or Company data. Never let provider claims grant Company administration, let a caller choose an Instance/subject, silently fall back from local to hosted recovery, or implement invitations/custom-role editing ahead of Stories 1.4–1.5.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Local recovery | Installer-verified bound local member and fresh proof | Member sets a policy-valid credential once; all old sessions/attempts are revoked | Generic invalid-proof response; validation keeps form usable |
| Expiry/replay/race | Expired, used, replaced, or concurrent proof | No second credential reset; exactly one claimant can proceed | Stable non-retryable code; installer may issue a fresh proof |
| Provider/partial failure | Proof claimed but Keycloak or catalog step fails | Fail closed, disclose commit state, and require safe reissue/retry | Record sanitized failed audit; never restore consumed proof |
| Federated identity | Hosted/provider-owned credential | No local proof or password form | Direct to configured provider recovery/help without account disclosure |
| Lockout change | Change would remove last effective admin or recovery method | Entire change is rejected | Precise repair code names the missing admin/recovery requirement |

</frozen-after-approval>

## Code Map

- `server/platform/migrations/catalog/*`, `server/platform/catalog.js` -- add versioned hashed recovery-proof lifecycle and migrate existing catalogs additively; never alter `001-*` history.
- `server/platform/migrations/company/*`, `server/platform/company-db.js` -- represent/query the active verified admin and working recovery invariant for new and already-active Companies.
- `server/platform/recover-local.js`, `server/platform/local-identity-admin.js`, new `server/platform/local-recovery-provider.js` -- replace the foundational unbounded reset handoff with verified proof issuance plus a separate narrowly scoped Keycloak recovery/session adapter; keep master installer credentials outside the API.
- `server/app/recovery.js`, `server/app/index.js`, `server/app/session.js` -- public proof validation/completion, atomic consumption, session/attempt revocation, provider-mode routing, stable errors, and sanitized audit.
- `server/app/administration.js`, `server/app/authorization.js` -- centralize the pre-commit final-effective-admin/recovery guard for later member/role/sign-in commands; current hardcoded grants remain authoritative.
- `src/features/company-setup.jsx`, new `src/features/account-recovery.jsx`, `src/lib/api.js`, `src/styles/global.css` -- accessible forgot/reset/provider-handoff states without persisting secrets or disturbing Company setup/workspace continuity.
- `deploy/local/realm.json`, `compose.yaml`, `.env.example`, `README.md`, `ACCESS-GUIDE.md` -- configure and document the least-privileged local recovery integration, expiry, verification, offline rehearsal, and secret handling.
- Existing unit, rendered, PostgreSQL integration, and real Keycloak suites -- extend the actual boundaries; retain Story 1.2 sign-in, draft, isolation, and navigation coverage.

## Tasks & Acceptance

**Execution:**
- [x] `server/platform/migrations/{catalog,company}/*`, `catalog.js`, `company-db.js` -- add recovery state and idempotent upgrades for new and active Companies.
- [x] `server/platform/recover-local.js`, `local-identity-admin.js`, new `local-recovery-provider.js` -- issue verified proof and reset only the bound local subject through a recovery-only Keycloak capability.
- [x] `server/app/recovery.js`, `index.js`, `session.js`, `errors.js` -- consume proof atomically, revoke every session/attempt, and report/audit completion or partial failure without secrets.
- [x] `server/app/administration.js`, `authorization.js` -- enforce and test the shared lockout guard for demotion, deactivation, verification loss, recovery disablement, replacement admin, and races.
- [x] `src/features/account-recovery.jsx`, `company-setup.jsx`, `src/lib/api.js`, `global.css` -- add responsive keyboard-accessible local reset and federated handoff with generic errors and no secret persistence.
- [x] `deploy/local/*`, server/UI/integration tests -- configure/document the recovery-only identity capability and prove the offline issuance-to-sign-in flow against real Keycloak.

**Acceptance Criteria:**
- Given a verified local member who forgot their credential, when they complete fresh installer-assisted recovery, then they set a new credential, prior sessions are unusable, and expired/reused proof cannot reset again.
- Given the local stack has no internet, when an eligible member recovers, then the flow completes using only local services; a federated identity is sent to its configured provider-owned recovery path.
- Given any user, role, or sign-in mutation would remove the final active verified effective admin or working recovery method, when submitted through the administration owner command, then nothing commits and a precise repair action is returned.
- Given recovery completes or a lockout mutation is blocked, when its audit event is inspected, then actor/subject/outcome/time are present and no credential, proof, token, or secret is present.

## Implementation Notes

- Added catalog schema v3 for hashed, expiring recovery proofs and Company schema v3 for recovery eligibility plus actor/subject/reason audit fields. Existing active Companies upgrade in place under the migration lock.
- The trusted installer CLI now issues one 15-minute code for an already-bound active verified member. Completion validates through a separate Keycloak service client, claims the proof atomically, revokes application sessions and callbacks, changes only the bound subject credential, logs out provider sessions, and records sanitized outcomes.
- Added `changeMemberAccess` as the administration owner command boundary. It locks all membership rows, evaluates hardcoded effective grants plus recovery eligibility, commits safe changes with audit, and separately audits blocked lockout attempts.
- Added a real `/recover` UI for local code/password completion and configured hosted-provider handoff. Recovery fields remain component state only and generic invalid-proof wording covers missing, expired, replaced, raced, and replayed codes.
- The local Compose/realm configuration now requires an independent recovery client secret. Existing realms can be reconciled idempotently with `npm run configure:local-identity`; master installer credentials are not available to request handling.

## Spec Change Log

## Review Triage Log

| Finding | Layer | Verdict | Route | Evidence |
|---|---|---|---|---|
| BH-01 | blind | high | patch | `changeMemberAccess` accepted string booleans, so continuity saw `"false"` as truthy while PostgreSQL would store false; strict role/boolean validation now runs before the transaction. |
| BH-02 | blind | high | patch | Application sessions were deleted before the provider credential changed, allowing an old-credential sign-in in the gap; provider reset/logout now precedes the transactional application-session and callback purge. |
| BH-03 | blind | maybe-false | defer | The shipped Keycloak policy is exactly `length(14) and notUsername`, which the pre-claim validator mirrors; only evidence that additional policies are supported would establish the claimed mismatch. |
| BH-04 | blind | medium | patch | An exception from the proof claim left `claimed` false and skipped rollback; the claim transaction now always attempts rollback before releasing its connection. |
| BH-05 | blind | medium | patch | A failed completion-audit write could replace the stable partial-failure response; failure audit is now best-effort and the original committed/non-retryable result is preserved. |
| BH-06 | blind | medium | patch | Every provider HTTP 400 was mapped to password policy, including logout after a successful reset; only a reset-password PUT 400 now receives that mapping. |
| BH-07 | blind | maybe-false | defer | A proof remains usable after later membership/recovery changes, but approved intent does not say whether the 15-minute proof is revocable after issuance; that product rule is required to decide. |
| BH-08 | blind | false | reject | The service account is confined to the configured realm, and the spec's design note permits administration of users in that realm; the adapter exposes only lookup, reset, and logout. Documentation now states the broader built-in-role risk without claiming a narrower Keycloak grant. |
| BH-09 | blind | medium | patch | The runbook stopped the API and then directed the member to `/recover`; it now explicitly restarts the API before the proof expires. |
| BH-10 | blind | medium | patch | Existing realms needed an independent recovery secret during reconciliation, but the listed command environment omitted it; the upgrade instructions now name the secret and reconciliation behavior. |
| BH-11 | blind | medium | patch | The standalone issuance command could reach a schema-v2 catalog before API startup; it now runs the additive catalog migrations before issuing a proof. |
| BH-12 | blind | medium | patch | Eligible identity and password-policy denials were attributable but unaudited; issuance denials and post-proof validation denials now record sanitized outcomes, while invalid proof/origin failures remain deliberately unattributable. |
| BH-13 | blind | low | patch | The README's blanket CSRF statement contradicted the proof-authorized public completion route; the route and its exact-Origin/proof security contract are now documented as the explicit exception. |
| BH-14 | blind | low | patch | The runbook still said schema version 2 although Story 1.3 adds version 3; it now says version 3. |
| EC-01 | edge | maybe-false | defer | Same root cause as BH-07: completion does not re-fetch membership, but whether issuance grants an independently valid 15-minute capability is unresolved by approved intent. |
| EC-02 | edge | high | patch | Same verified race as BH-02; successful provider reset/logout now happens before the final application-session and callback purge. |
| EC-03 | edge | medium | patch | Same verified transaction defect as BH-04; every claim error now reaches rollback. |
| EC-04 | edge | high | patch | Same verified coercion defect as BH-01; untyped booleans and unknown roles are rejected before continuity evaluation. |
| EC-05 | edge | medium | patch | Same verified standalone-schema defect as BH-11; the recovery command now migrates the catalog first. |
| EC-06 | edge | medium | patch | Same verified runbook defect as BH-09; the API restart is now an explicit recovery step. |
| EC-07 | edge | false | reject | Same claim as BH-08: realm scope and adapter operations match the spec's stated boundary, although the built-in role remains broader than the adapter and is documented as sensitive. |
| EC-08 | edge | medium | patch | The UI chose copy only by error code and ignored `committed=true`; any committed failure now clears the stale proof and requires a fresh installer code. |
| EC-09 | edge | medium | patch | Same verified mapping defect as BH-06; non-reset 400 responses now remain provider-operation failures. |
| EC-10 | edge | low | patch | Two submissions from one render could pass the asynchronous state guard and produce contradictory results; a synchronous ref now admits only one in-flight submission. |
| VG-01 | verification-gap | medium | patch | Pre-verified: password-policy tests exercised only the helper, not proof completion; the service test now proves rejection leaves claim/session state untouched and permits a valid retry. |
| VG-02 | verification-gap | medium | patch | Pre-verified: issuance had only an eligible fixture; tests now reject absent/inactive Companies and missing eligible membership, assert all three membership predicates, and require denied audit. |
| VG-03 | verification-gap | medium | patch | Pre-verified: no test exercised the public Origin boundary; an HTTP test now proves a foreign Origin is rejected before proof/provider access. |
| VG-04 | verification-gap | medium | patch | Pre-verified: component tests bypassed the delivered route; tests now assert the Express `/recover` registration and that `ProductEntry` renders recovery at that pathname. |
| VG-05 | verification-gap | low | patch | Pre-verified: local recovery config existed only in UI mocks; an HTTP test now asserts the startup-built local installer-assisted payload. |
| VG-06 | verification-gap | medium | patch | Pre-verified: partial-failure state was never serialized through Express; the route test now asserts `RECOVERY_FAILED`, `committed:true`, and `retryable:false`. |
| VG-07 | verification-gap | medium | patch | Pre-verified: production recovery construction was embedded in uncalled `main`; provider-specific construction is now a testable helper with local and hosted configuration coverage. |

## Design Notes

The approved Story 1.1 policy makes the local installer the human-verification authority. Recovery proof authorizes one reset for the already-bound subject; it does not prove email ownership, create membership, or change issuer/subject. A dedicated recovery capability may administer only users in the configured local realm; the master installer credential remains an operator-only tool. The administration guard is an owner-command invariant, not a UI convention, so Stories 1.4 and 1.5 cannot bypass it.

## Verification

**Commands:**
- `npm test` -- passed 20 unit and 21 rendered UI tests in the Node 24 container.
- `npm run test:server` -- passed 37 tests covering proof lifecycle, redaction, ordered provider/application revocation, provider routing, validation boundaries, HTTP contracts, and the lockout guard.
- `npm run test:integration` -- passed 10 PostgreSQL/TLS subtests in the Node 24 container, including additive schema-v1-to-v3 upgrade, atomic replay protection, session revocation, isolation, and audit persistence.
- `npm run test:keycloak` -- real offline Keycloak smoke passed issuance/reset, old-password and old-session rejection, replay rejection, and new-credential sign-in.
- `npm run build` -- production frontend compiled on the host and in the Node 24 container.
- Review-patch verification reran every command above. The host test runner was blocked before code loading by a sandbox `EPERM` on the parent user directory, so the same suites were rerun successfully in the existing clean Node 24 image with the changed sources mounted read-only.
- Clean Docker image rebuild reached `npm ci` but the machine's HTTPS-inspection certificate was not supplied as the documented BuildKit `npm_ca` secret. No dependency changed; verification used the existing clean Node 24 image with the changed source mounted read-only and kept TLS verification enabled.
