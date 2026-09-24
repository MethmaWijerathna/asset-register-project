---
title: 'Story 1.2: Sign in and resume a permitted task'
type: 'feature'
created: '2026-09-19'
status: 'done'
route: 'dispatch'
story_key: '1-2-sign-in-and-resume-a-permitted-task'
baseline_commit: 'NO_VCS'
review_loop_iteration: 2
context:
  - '{project-root}/_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Sign-in always returns to `/`; the application cannot safely resume an opened task, show destinations from current Company permissions, or distinguish expiry from forbidden access.

**Approach:** Add a server-owned continuation and destination policy to the Story 1.1 identity boundary. Recheck active membership and permission before opening a responsive Company shell, preserving safe task context while returning forbidden links to a neutral state.

## Boundaries & Constraints

**Always:** Resolve Company and permissions from the verified session and membership on every protected request. Apply issuer/audience/signature/state/nonce/PKCE checks to configured local or hosted OIDC. Use rotated Secure HttpOnly sessions and same-origin CSRF; keep credentials/tokens out of browser storage. Show only permitted destinations, keep Company/current-section identity visible, preserve safe unsent text where feasible, and support keyboard use and announced states.

**Never:** Trust provider roles, browser-supplied routing, hidden navigation, or a return URL as authorization. Never create an open redirect, disclose forbidden record metadata, show an Instance switcher, persist secret drafts, implement role management/invitations/recovery, or activate prototype browser data.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Local/hosted sign-in | Configured provider; active member | Company-bound session and permitted landing/task | Provider tokens stay server-side; claims grant no Company rights |
| Permitted deep link | Signed-out member opens known destination | Sign in, recheck permission, resume canonical path | Accept registered relative destinations only |
| Forbidden/stale link | Unknown or revoked destination | Neutral denial and safe permitted landing | Reveal no record metadata |
| Expiry/revocation | Protected task open | Next request denied; fresh sign-in required | Preserve allowlisted ordinary draft fields only |
| Tampering | Invalid OIDC, routing selector, return target, or CSRF | No session or mutation commit | Audit safely attributable Company denial without secrets |

</frozen-after-approval>

## Code Map

- New catalog migration — add bounded OIDC continuation data without altering `001-instances.sql`; reuse catalog audit.
- `server/app/identity.js`, `session.js` — reuse verified OIDC and secure sessions; consume safe continuations under configured local/hosted policy.
- `server/app/instance-context.js`, new authorization module — add server-owned destinations/grants to active-member lookup and audit denials.
- `server/app/index.js` — return server-derived Company/navigation/destination and protect SPA deep links.
- `server/platform/company-db.js`, Company migrations — upgrade active Story 1.1 Company databases before serving Story 1.2 grants; prove version-1-to-version-2 behavior.
- `001-administration.sql` — use active `company_admin` membership; defer configurable roles to Story 1.5.
- `src/features/company-setup.jsx`, `src/lib/api.js` — retain provisioning; add one expiry/reauthentication path.
- New `src/features/workspace-shell.jsx`, `global.css` — real shell, neutral states, and persistent/compact/drawer navigation; never use prototype auth/data.
- `src/features/*.test.jsx` and test setup — render the real shell/setup consumers under a DOM harness; cover permission recovery, member-scoped drafts, and responsive/focus semantics.
- Existing server/integration/Keycloak/client tests — cover provider callbacks, continuation, denial audit, and the edge-case matrix.

## Tasks & Acceptance

**Execution:**
- [x] Add an additive migration for registered return destinations; store no external URLs or secrets.
- [x] Extend identity start/callback for configured local approval or hosted membership; consume continuation once and recheck permission before redirect.
- [x] Add server-owned destinations/grants from active membership; audit attributable denial and honor deactivation on the next request.
- [x] Add protected workspace/deep-link handling with neutral errors and safe landings: `Overview`, or `My Requests` for own-work-only members.
- [x] Build the responsive shell and scoped safe-draft restoration with filtered navigation, visible focus, and announced outcomes.
- [x] Test provider policy, continuations, navigation, expiry/revocation, tampering, responsive semantics, and drafts.
- [x] Scope retained drafts to the server-derived member/Company context so the same member can resume after reauthentication without another member seeing the text; fail closed when browser storage is unavailable.
- [x] Render `CompanySetup` and `WorkspaceShell` in executable component tests covering forbidden deep-link recovery, history, draft edit/remount, mobile drawer focus, responsive semantics, and busy-navigation suppression.
- [x] Cover a signed hosted-mode callback end to end and harden reviewed request edges: local incomplete setup continuations, repeated destination values, attributable destination audit, malformed JSON mapping, unexpected callback failures, and runtime-capacity cleanup.
- [x] Apply pending Company migrations to already-active Instances before Story 1.2 access, without recreating databases or first administrators; test an existing schema-v1 Company upgrade.
- [x] Scope both setup and workspace drafts to server-derived identity/Company context, preserving the same identity across reauthentication while preventing provider-account crossover.
- [x] Attribute validated OIDC denials to the validated identity rather than an unrelated session, audit inactive hosted membership, and test both cases.
- [x] Make async workspace navigation latest-request-wins and surface shell errors; make draft persistence outcomes honest and mobile drawer background/focus behavior complete.
- [x] Extend rendered/API tests for scope stability and separation, signed-out deep-link handoff, desktop/tablet/mobile transitions, and complete logout revocation.

**Acceptance Criteria:**
- Given an existing local member and no internet, when they sign in, then a Company-bound session opens only their permitted task without credentials or bearer tokens in browser storage.
- Given a hosted Instance and configured hosted provider, when an existing member signs in, then the same boundary applies and provider claims alone grant no permissions.
- Given an unauthenticated deep link, when sign-in completes, then it resumes only if currently permitted; otherwise a neutral denial reveals no record metadata and offers a safe landing.
- Given a permitted member on desktop, tablet, or phone, when the workspace renders, then only authorized destinations appear, Company/current-section identity remains visible, navigation adapts accessibly, and no Instance switcher exists.
- Given logout, expiry, role revocation, or deactivation, when the next protected page or API is requested, then access is denied until fresh valid sign-in and safe ordinary draft text can be restored.
- Given invalid OIDC proof or invalid same-origin CSRF, when processed, then no session or mutation commits and safely attributable denial is audited within the Company.

## Implementation Notes

- Added a catalog schema-v2 continuation registry and one-time OIDC continuation, plus a bounded Company role migration for `company_admin` and own-work `employee` access.
- Local approval and hosted-member policy share the verified OIDC adapter. Hosted claims never create Company grants; an active database membership is required before a session is issued.
- Workspace responses contain only server-derived destinations and a current permitted section. Unknown, stale, and revoked destinations return a neutral state with a permitted safe landing.
- Deactivation removes application sessions for the identity on the next protected request. Attributable callback, routing, membership, destination, and CSRF denials are audited without request secrets.
- The responsive workspace shell retains Company/section identity, keyboard focus and announcements, a desktop/compact/mobile drawer, and one bounded allowlisted ordinary-text draft in session storage.
- Direct visits to a destination revoked since the link was created now preserve the authenticated session, open the server-provided safe landing, and announce a neutral denial.
- Workspace responses now carry a stable opaque SHA-256 scope derived from the server-resolved Company and member. Draft storage requires that scope, isolates members in the same browser session, and fails closed when storage access is blocked.
- The real Company setup and workspace shell now have a jsdom rendering harness covering safe recovery and history, scoped draft remounts, responsive drawer focus containment/restoration, and disabled navigation during requests.
- Local setup retains a registered task through provisioning; repeated destination parameters fail explicitly; attributable destination denials are audited; malformed JSON and unexpected callback failures have honest recovery mappings; runtime admission is released even when connection setup throws.
- Existing active Companies now run idempotent pending Company migrations before runtime membership access, preserving their database and original administrator while upgrading schema version 1 to version 2.
- Setup drafts use a server-derived verified-identity scope, while workspace drafts use the server-derived Company/member scope. Navigation ignores stale responses, shell errors stay visible, persistence reports failure honestly, and the mobile drawer hides and contains background interaction.
- Callback denial audit uses only a cryptographically validated failing identity, inactive hosted membership is audited, and logout removes the server session before the client returns to sign-in.

## Spec Change Log

- Review loop 1 — The original plan named safe-draft restoration and focused UI tests without defining identity scoping or a runnable component harness. Require a server-derived opaque member/Company draft scope and real rendered-consumer tests, avoiding cross-user draft disclosure and green helper-only coverage. Also make the reviewed auth/request edge corrections explicit. KEEP the one-time registered continuations, provider-neutral membership boundary, filtered server navigation, neutral safe landing, responsive shell, Story 1.1 provisioning behavior, and passing PostgreSQL/Keycloak isolation coverage. With `baseline_commit: NO_VCS`, no mechanical revert is available; re-derive the affected files in place from this amended plan.
- Review loop 2 — The plan assumed new Company migrations would reach active Story 1.1 databases and scoped only post-activation drafts. Require an idempotent active-Company migration path, identity-scoped setup drafts, trusted validated-identity denial audit, latest-request-wins navigation, honest persistence/error states, and boundary-level scope/logout tests. This avoids schema drift, cross-account setup leakage, misattributed audit, stale navigation, and unverified sign-out. KEEP all Review loop 1 behavior and tests, additive migration safety, provider-neutral grants, neutral denial, and the passing Node 24/PostgreSQL/Keycloak verification. `NO_VCS` still prevents mechanical revert; re-derive affected paths in place.

## Review Triage Log

| Reviewer finding | Verdict and evidence |
| --- | --- |
| Blind: local first-time sign-in from a workspace URL is denied | medium — verified in `resolveSignInDestination`; an unbound or pending local identity is allowed to resume only `/`, although the UI sends the registered workspace path. |
| Blind: Google Fonts request conflicts with offline operation | low — verified, but the import predates Story 1.2 and system fallbacks keep the app usable; defer as existing privacy/offline hardening. |
| Blind: documented manual image tag does not match Compose | false — Compose project `assetflow-local` plus service `api` resolves to `assetflow-local-api`; the documented tag was used successfully by the running service. |
| Blind: default `sessionStorage` evaluation can throw before draft guards | medium — verified; default parameters are evaluated before either `try`, so restricted storage can crash shell initialization. |
| Blind: workspace draft crosses logout to another user | medium — verified; the unscoped session key is intentionally retained for reauthentication and can expose the prior member's ordinary note in the same tab. |
| Blind: repeated live-region text may announce only once | low — verified, but announcing every keystroke would also be disruptive and a more complex announcement scheme is disproportionate to this minor outcome. |
| Blind: navigation remains enabled while a request is busy | medium — verified; rapid clicks can race workspace responses and render an older selection. |
| Blind: mobile drawer does not fully restore/contain focus | medium — verified; Escape restores focus, while scrim close can drop focus and Tab can reach obscured page content. |
| Blind: routing denylist misses selector synonyms | false — the cited values are ignored by every handler and cannot influence catalog-derived routing; canonical Instance/database selectors are denied before runtime access. |
| Blind: malformed JSON is reported as service unavailable | medium — verified; Express assigns HTTP 400 but the generic mapper emits `SERVICE_UNAVAILABLE`, unknown commit state, and retryable true. |
| Blind: callback infrastructure failures become invalid-callback errors | medium — verified; the route maps unexpected database/provider failures to `INVALID_CALLBACK`, giving the wrong recovery action. |
| Blind: identity-start endpoint has no rate limit or expiry index | low — verified pre-existing local-loopback exposure; ordinary use is unlikely to exhaust storage, and a distributed limiter exceeds this story's demonstrated need. |
| Blind: SQL destination registry is unused beside the JS registry | low — verified; drift is possible, but no runtime or documented operator edits this internal seed table. |
| Blind: runtime database role can insert arbitrary audit rows | low — verified pre-existing trusted-platform behavior; exploitation already requires compromise of catalog-held runtime credentials. |
| Edge: two parallel browser-tab sign-ins invalidate both attempts | low — verified because the shared attempt cookie is replaced; retry succeeds, and multi-tab simultaneous sign-in is uncommon relative to the state/cookie redesign required. |
| Edge: repeated destination parameters silently choose the landing | low — verified; an array becomes `undefined`, so a malformed link opens the safe landing rather than failing explicitly. |
| Edge: forbidden workspace destination is not audited | medium — verified; `authorizeDestination` throws outside an audit guard despite an attributable active session and Instance. |
| Edge: runtime pool construction can leak an admitted slot | low — verified only for exceptional URL/pool construction after admission; moving construction under cleanup is a direct defensive correction. |
| Edge: storage property access can crash draft restoration | medium — duplicate verified default-parameter issue; property access occurs before fail-closed handling. |
| Edge: responsive semantics have no executable UI test | medium — verified; current scripts exercise helpers and APIs but never render `WorkspaceShell` or its drawer semantics. |
| Verification: hosted callback has helper-only coverage | medium — verified; no signed callback runs through `createIdentity` with `providerType: 'hosted'`, so callback forwarding could regress undetected. |
| Verification: forbidden deep-link recovery is untested in the browser consumer | medium — verified; server payload assertions do not execute `CompanySetup` catch, retry, history, or retained-shell behavior. |
| Verification: safe-draft helper tests do not cover workspace wiring | medium — verified; no test renders the textarea, persists an edit, and remounts it from the same member-scoped storage. |
| Pass 2 blind: active Story 1.1 Companies never run Company migration 002 | medium — verified; `initialize` applies it only during provisioning, while active Instances return without a Company migration path. |
| Pass 2 blind: locally unapproved validated identity denial is not attributable | medium — verified; validated issuer/subject is discarded when local approval fails, preventing correct Company audit. |
| Pass 2 blind: SQL and JS destination registries can drift | low — carried: the code still matches the earlier unused-registry finding; no runtime or operator edits the SQL registry. |
| Pass 2 blind: parallel-tab sign-in attempts conflict | low — carried: shared attempt-cookie replacement remains, retry is available, and the required redesign remains disproportionate to this uncommon case. |
| Pass 2 blind: anonymous sign-in starts lack throttling/indexing | low — carried: local-loopback exposure and bounded expiry make ordinary exhaustion unlikely; rejected for this story. |
| Pass 2 blind: Company setup draft is unscoped | medium — verified; global Company name/operation keys can cross identities after expiry or provider account change. |
| Pass 2 blind: transient pending poll failure stops automatic polling | false — the pending UI remains visible with an explicit “Check and resume setup” action, so the user is not stranded. |
| Pass 2 blind: popstate workspace responses can commit out of order | medium — verified; no request generation/path check prevents an older response replacing the current history destination. |
| Pass 2 blind: failed draft persistence announces success | medium — verified; `writeSafeDraft` fail-closes to `{}`, while the shell always emits the success string. |
| Pass 2 blind: open drawer leaves page content exposed to assistive navigation | medium — verified; keyboard focus is trapped, but main/background semantics remain available while the overlay is open. |
| Pass 2 blind: external Google Fonts request | low — carried and already deferred as pre-existing offline/privacy hardening. |
| Pass 2 blind: rendered tests omit desktop/tablet and auth transitions | medium — verified in part: the harness covers phone behavior but not signed-out handoff, logout, storage failure outcome, or resize modes. |
| Pass 2 blind: destination seed does not reconcile conflicts | low — verified but currently no runtime consumes the seed table, so the claimed operational drift has negligible present effect. |
| Pass 2 edge: invalid callback audits an unrelated valid session | medium — verified; callback error handling derives the audit actor from the request’s existing session instead of the validated failing identity. |
| Pass 2 edge: inactive hosted Instance denial is not audited | medium — verified; resolution reaches `WORKSPACE_NOT_READY` before any attributable membership-denial audit. |
| Pass 2 edge: popstate responses race | medium — duplicate verified out-of-order history finding. |
| Pass 2 edge: workspace operation errors are hidden while the shell remains mounted | medium — verified; `report` sets `error`, but the workspace render passes only `notice` to the shell. |
| Pass 2 edge: selecting the active mobile destination leaves the drawer open | low — verified; the current-section effect does not rerun when the path is unchanged, while closing before navigation is direct. |
| Pass 2 edge: draft write failure announces success | medium — duplicate verified persistence-outcome finding. |
| Pass 2 edge: legacy `matchMedia` listeners can throw | low — verified for older listener-only implementations; optional fallback is a direct compatibility correction. |
| Pass 2 verification: draft-scope uniqueness is not asserted at the API boundary | medium — verified; tests accept one 64-hex value and synthetic scopes, so a constant server scope would pass. |
| Pass 2 verification: signed-out deep-link handoff is untested | medium — verified; rendered tests start active and never assert the sign-in link’s registered or fallback `returnTo`. |
| Pass 2 verification: provisioning/recovery transitions lack component coverage | low — this is primarily pre-existing Story 1.1 UI behavior with server integration coverage; defer broader component regression coverage. |
| Pass 2 verification: logout lacks client and server executable coverage | medium — verified; no test clicks Sign out or proves the prior session cookie becomes unusable. |

| Final blind: Company migration 002 reruns after every process restart | medium — verified; the process cache avoided repeats only until restart. Patched migration access to lock, check `schema_versions`, and apply version 2 only when pending. |
| Final blind: SQL and JavaScript destination registries can drift | low — carried; the code still matches the earlier unused-registry finding and no runtime or operator edits the SQL registry. |
| Final blind: destination seed does not reconcile conflicts | low — carried; the seed remains unused at runtime, so stale seeded values have negligible present effect. |
| Final blind: parallel-tab sign-in attempts conflict | low — carried; shared attempt-cookie replacement remains and retry is available. |
| Final blind: anonymous sign-in starts lack throttling | low — carried; this remains a pre-existing local-loopback hardening concern outside the story. |
| Final blind: OIDC attempt expiry cleanup lacks an index | low — carried with the earlier throttle/index finding; ordinary local use keeps the bounded table small. |
| Final blind: expired session cleanup is unindexed and tied to new session issue | low — verified pre-existing behavior; expired tokens fail closed on lookup and ordinary local volume makes the added index/maintenance policy disproportionate here. |
| Final blind: repeated retry requests can accumulate background jobs | medium — verified in the Story 1.1 provisioning scheduler; each authenticated retry adds a promise before advisory-lock resolution. Deferred as pre-existing provisioning admission work. |
| Final blind: retry can briefly show pending after the Instance is already active | low — verified only for a stale/concurrent retry; normal active UI does not expose retry and the next poll self-corrects, so rejected as negligible. |
| Final blind: transient pending poll failure stops automatic polling | false — carried; the pending/failed screen retains an explicit Check and resume setup action. |
| Final blind: external Google Fonts request | low — carried and deferred as pre-existing offline/privacy hardening. |
| Final blind: browser security headers omit CSP, HSTS, and frame restrictions | medium — verified pre-existing server hardening gap; deferred because a safe policy must account for current assets and local certificate operation. |
| Final blind: an open drawer survives a desktop resize and reopens on return to mobile | low — verified; patched the viewport transition to close the drawer when leaving mobile mode. |
| Final blind: repeated draft success text may not be re-announced | low — carried; repeated per-keystroke announcements would be disruptive and the persistence result remains available. |
| Final edge: advisory unlock failure can prevent catalog-client release | medium — verified; patched cleanup with a nested `finally` so the checked-out client is always released. |
| Final edge: an in-flight workspace response can outlive logout | low — the normal busy state blocks the user path, but a narrow queued/programmatic race remained; patched logout to invalidate outstanding navigation generations. |
| Final edge: malformed retained setup operation IDs can block creation | medium — verified; scoped storage is untrusted input and a nonempty invalid value was reused. Patched restoration to accept only a UUID and regenerate otherwise. |
| Final edge: a JSON `null` error response causes an unclassified client exception | medium — verified; patched the API client to map non-object JSON to the stable service error and added a unit test. |
| Final edge: oversized JSON maps to retryable service failure | medium — verified; patched the server mapper to return non-retryable `PAYLOAD_TOO_LARGE` and added a request test. |
| Final edge: selecting a mobile destination hides navigation without restoring focus | medium — verified; patched selection to use the common drawer close path and tested focus restoration. |
| Final verification: expired active-workspace recovery lacked rendered coverage | medium — pre-verified by the verification layer; added a component test proving sign-in recovery, expiry messaging, and retained scoped draft text. |
| Final verification: retry-to-active provisioning lacks rendered coverage | low — carried with the earlier provisioning/recovery component-gap finding; server integration covers the durable transition and broader Story 1.1 UI regression remains deferred. |

## Verification

**Commands:**
- `npm test`; `npm run test:server` — rendered UI/client, identity, authorization, session, and audit checks pass.
- `npm run test:integration`; `npm run test:keycloak` — Company isolation, revocation, CSRF, and offline OIDC continuation pass.
- `npm run build` — frontend compiles.

**Manual checks:**
- Verify keyboard navigation, focus/announcements, and desktop/tablet/phone layouts.

**Recorded 2026-09-20:**
- `npm test` passed 18/18 tests.
- `npm run test:server` passed 12/12 tests.
- `npm run build` passed.
- `npm run test:integration` could not start because the disposable PostgreSQL and TLS test environment is not configured in this workspace. The integration and Keycloak suites were extended and remain for the configured Docker verification pass.
- Follow-up Docker verification supplied the disposable PostgreSQL/TLS environment: integration passed 9/9, the real Keycloak smoke passed, and the running Node 24 container served `/api/v1/health` and `/workspace/overview` with HTTP 200.
- After the forbidden deep-link fix, `npm test` passed 18/18, `npm run test:server` passed 12/12, and `npm run build` passed again.
- Review-loop verification passed 18/18 unit tests, 5/5 rendered component tests, 16/16 server tests, 9/9 PostgreSQL integration subtests, the real Keycloak smoke, and the production build. The rebuilt Node 24 container serves health and workspace routes with HTTP 200.
- Review loop 1: `npm test` passed 18/18 unit tests and 5/5 rendered component tests; `npm run test:server` passed 16/16 including a signed hosted callback; `npm run build` passed.
- Review loop 1: `npm run test:integration` and `npm run test:keycloak` could not start because `TEST_DATABASE_URL` (and the disposable TLS/Keycloak environment) is not configured in this process. The hosted signed-callback path also runs locally in the server suite; the PostgreSQL integration additions remain ready for the configured Docker pass.
- Review loop 2: `npm test` passed 19/19 unit tests and 13/13 rendered component tests; `npm run test:server` passed 19/19; `npm run build` passed.
- Review loop 2: the rebuilt Node 24 Docker image passed 10/10 PostgreSQL integration subtests, including an active schema-v1 Company upgrade, and the real Keycloak smoke test. After restart, `/api/v1/health` and `/workspace/overview` both returned HTTP 200.
- Final review patches: `npm test` passed 20/20 unit tests and 14/14 rendered component tests; `npm run test:server` passed 20/20; `npm run build` passed. The rebuilt image again passed 10/10 PostgreSQL integration subtests and the real Keycloak smoke test; the restored live health and workspace routes returned HTTP 200.
