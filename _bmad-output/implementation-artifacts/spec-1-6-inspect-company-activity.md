---
title: 'Story 1.6: Inspect Company activity'
type: 'feature'
created: '2026-09-27'
status: 'done'
route: 'dispatch'
review_loop_iteration: 4
baseline_commit: '2fbec7d34eb48fb1644bbd200733702e8ecefdcd'
context:
  - '_bmad-output/implementation-artifacts/epic-1-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Company access and administration changes are audited internally, but an authorized colleague cannot inspect a trustworthy, Company-scoped activity trail. Existing events are split between Company and catalog storage and do not consistently carry safe, human-readable context.

**Approach:** Add a permission-gated Audit Logs page and read APIs over a unified, newest-first activity projection. Capture sufficient safe context for new committed and attributable denied/failed events, while displaying older sparse events honestly rather than fabricating history.

## Boundaries & Constraints

**Always:** Resolve Company from the verified session binding; require the effective `audit:view` grant independently for page and every audit API, including recent activity. Show actor, entity type/name, description, outcome, relevant before/after, safe reason, and UTC instant where known. Keep Company changes and their audit record transactional; persist attributable denials/failures without a business commit. Redact credentials, recovery material, invitation tokens, bearer tokens, connector secrets, and raw payloads from both stored and returned audit data.

**Never:** Query another Company or expose unbound catalog events; trust client-supplied Company IDs; make the browser/prototype audit store authoritative; imply missing historical context was recorded; build the Overview activity widget in this story.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|---------------|----------------------------|----------------|
| Committed change | Authorized member changes a role, member, or invitation | One attributable success entry with safe entity and before/after context, UTC time; business change and Company audit commit together | Rollback yields neither committed change nor success entry |
| Denied or failed attempt | Attributable Company action is rejected | Failure/denial entry names the safe subject and reason without implying a business commit | No raw request body, protected record, secret, or cross-Company metadata |
| Browse or recent feed | `audit:view` member requests logs with search/filters or recent entries | Only bound Company's Company events plus its exact-instance catalog events; newest first with deterministic tie ordering, bounded pagination | Invalid filter/cursor rejected; empty and no-match states distinguished |
| No grant or revoked grant | Member opens Audit Logs deep link or either API | Neutral access denial and no entries, effective on next request | No hidden rows or record metadata in page/response |
| Sparse older event | Stored row lacks actor/entity display context | Truthful safe fallback (available identity/action/ID or “unknown”), never invented before/after | Display remains usable if linked member/role was renamed or deactivated |

</frozen-after-approval>

## Code Map

- `server/app/authorization.js` — `DESTINATIONS`, `grantsFor`, `requirePermission`; register Audit Logs with `audit:view`, do not use `company:admin` as its gate.
- `server/app/instance-context.js`, `server/app/index.js` — verified binding, request guard, workspace/API routes; derive audit scope from `instanceContext` and add page route.
- `server/platform/migrations/company/001-administration.sql`, `003-administration-recovery.sql`, `004-member-invitations.sql`, `005-roles-permissions.sql` — existing Company audit schema and seeded grant; add only forward migration(s) for safe audit metadata/reader privilege.
- `server/platform/migrations/catalog/001-instances.sql`, `server/platform/audit.js` — separate instance-scoped catalog events; never include null-instance or other-instance rows.
- `server/platform/company-db.js` — migration and runtime SQL grants; currently permits audit INSERT but not SELECT.
- `server/app/administration.js` — transactional Company audit writers, including invitation and role context; avoid exposing raw `details` such as invitation email without a safe projection.
- `src/features/company-setup.jsx`, `src/features/workspace-shell.jsx`, `src/lib/api.js`, `src/styles/global.css` — delivered navigation/deep links, injected API client, page and responsive shell styling; `src/App.jsx` prototype logs are not authoritative.
- `server/tests/request-edges.test.js`, `server/tests/isolation.integration.test.js`, `src/features/workspace-shell.test.jsx` — API/security/isolation and route/UI test anchors.

## Tasks & Acceptance

**Execution:**
- [x] `server/platform/migrations/company/`, `server/platform/company-db.js` — add forward-only safe metadata/read grants needed for the audit projection; preserve existing rows and writer permissions.
- [x] `server/app/administration.js`, `server/platform/audit.js` and relevant HTTP failure paths — enrich every new attributable committed, denied, or failed event using explicit safe fields/reason codes, transactionally for committed Company changes, without persisting secrets. Route-shape, identity-email, continuation, validation, not-found, stale, continuity, rollback, and infrastructure outcomes for member access, role, invitation issue/acceptance, provisioning, recovery, routing, authorization, and CSRF must all enter an audited failure boundary; rollback/audit failures must never replace the original stable result. Preserve validated attempted role/invitation names and target IDs as safe failure subjects, including a discovered invitation ID from acceptance preflight; capture the known Company name at initialization.
- [x] `server/app/audit-log.js`, `server/app/index.js`, `server/app/authorization.js` — expose permission-checked, bounded `/api/v1/audit-logs` and `/api/v1/audit-logs/recent` queries from bound Company context; merge sources, validate search/filters/cursor and exclusive date bounds against PostgreSQL-representable values, and project an allowlisted response with opaque Company-scoped public entry identifiers. Constrain projected actions/outcomes, keep actor and entity semantics distinct, force member semantics for member access/deactivation/role-assignment events even when the member is missing, recover safe legacy role names/IDs, classify invitation acceptance and catalog Company actions correctly, and keep search aligned with the exact visible description, reason, and sanitized actor/entity fallbacks under one shared nonblank Unicode-code-point/control/length policy. Best-effort denial auditing must not mask any stable authorization, CSRF, or safe-landing result.
- [x] `src/features/company-setup.jsx`, `src/features/workspace-shell.jsx`, new audit page, `src/styles/global.css` — add Audit Logs destination/deep link and accessible rows, search/filters with matching client bounds and actionable validation errors, loading/empty/no-match/denied/authentication/error/completion states, truthful outcome copy, request-race protection, and a Clear action that always reloads the unfiltered page; keep Overview unchanged.
- [x] Server and UI tests — cover every matrix row, mixed-source ordering/pagination, next-request revocation, cross-Company isolation, opaque IDs, secret canaries, safe historical role/member/invitation fallbacks, constrained malformed/blank/control legacy values, interactive cursor navigation, validation outside transaction startup, audit/rollback failure preservation at each denial gate, filter races, and clear-after-invalid behavior. Restore affected-member version-bump coverage for role-grant changes. Database-backed tests must assert trigger-generated access-change presentation and search matches/nonmatches from both sources, and downgrade fixtures must remove and restore every current Company and catalog schema version.

**Acceptance Criteria:**
- Given an authorized viewer, when the recent endpoint and Audit Logs page load, then they apply the same Company scope, presentation contract, and ordering; the recent endpoint returns a bounded prefix suitable for a later Overview widget.
- Given audit writes or reads, when supplied with caller-controlled routing fields or protected values, then no Company boundary or secret disclosure occurs.

## Implementation Notes

- Added forward Company and catalog audit migrations, safe Company presentation snapshots, an allowlisted mixed-source reader, permission-checked list/recent routes, and an Audit Logs page. Existing invitation audit email payloads are removed by the Company migration.
- Server suite: 69/69 passed. UI suite: 40/40 passed. Production build passed. PostgreSQL integration test syntax passed, but its execution stops before setup because `TEST_DATABASE_URL` is not configured; test TLS inputs are also required. The new real-database migration/isolation assertions remain unverified in this environment.
- Review loop 1 reversed the code diff to re-derive it against the amended spec; the earlier verification results describe the reversed implementation, not the new one.
- Re-derived implementation verification: server 74/74, browser/library unit 20/20, and UI 41/41 passed; production build and changed-module syntax checks passed. The PostgreSQL integration suite still exits before setup because `TEST_DATABASE_URL` is absent (and its TLS fixtures are required), so its new live migration, trigger, search, and isolation assertions are present and syntax-checked but not executed here.
- Review loop 2 re-derived verification (2026-09-29): server 79/79, UI 43/43, and browser/library unit 20/20 passed; the production build and diff checks passed. All five matrix rows are exercised by passing server/UI tests. `npm run test:integration` was attempted again and stopped at its explicit setup assertion because `TEST_DATABASE_URL` is absent; required TLS fixtures are also unavailable, so the live PostgreSQL assertions remain deferred and recorded in `deferred-work.md`.
- Review loop 3 re-derived verification (2026-09-29): server 78/78, UI 45/45, and browser/library unit 20/20 passed; the production build, changed-module syntax checks, and diff checks passed. A final focused server rerun after canonical visible-text and cursor-date corrections also passed 78/78. The PostgreSQL integration attempt still stops at the missing `TEST_DATABASE_URL` setup assertion, with TLS fixtures likewise unavailable.
- Final implementation verification (2026-10-08): server 71/71 on Node 24, UI 48/48, browser/library unit 20/20, production build, and live PostgreSQL/TLS integration 13/13 passed. The disposable database run resolved the earlier unverified migration, trigger, search, grant, and isolation checks. Independent review findings were triaged below; concrete presentation and failure-boundary issues were patched, with no new unresolved Story 1.6 defect deferred.

## Spec Change Log

- Loop 1: Independent review found UTC-day drift, search matching hidden/current rather than displayed historical fields, unattributed denied role/invitation/member actions, unnamed Company events and misclassified catalog Company actions, plus missing real-database checks of the trigger and search. Tasks and design notes now require explicit UTC boundaries, safe display-aligned search, known safe subjects/entity names, source-aware classification, and database-backed assertions. Avoid repeating the known-bad audit projection/filter behavior. KEEP the verified-session Company scope, independent `audit:view` checks, two-source deterministic microsecond cursor, redacted allowlist, forward migrations, accessible page states, and passing unit/UI/build coverage.
- Loop 2: Independent review found incomplete member-access and invitation-acceptance failure auditing, PostgreSQL-invalid year-zero filters/cursors, search that did not match the displayed description or sanitized fallbacks, incomplete legacy entity fallbacks, unconstrained legacy action/outcome projection, invitation acceptance classified as a member, and missing pagination/completion UI verification. Tasks and design notes now make those contracts explicit. Avoid repeating partial denial coverage, JavaScript-only timestamp acceptance, raw-field search/projection, or insert-only assumptions about historical usability. KEEP exact bound-Company scope, independent `audit:view` authorization, safe reason/presentation allowlists, deterministic mixed-source pagination, explicit UTC boundaries, accessible page states, and the verified server/UI/build behavior.
- Loop 3: Independent review found route/preflight validation and rollback failures outside the audited command boundary, invitation entities borrowing identity/member subjects, maximum-date overflow, mismatched Unicode and normalized-reason search rules, denial-audit failures masking 403s, authentication errors without recovery action, request races, clear-after-invalid state, and a stale integration downgrade marker. Tasks and design notes now require end-to-end audited failure boundaries, actor/entity separation, one canonical visible/search policy, bounded exclusive dates, best-effort audit preservation, deterministic UI request state, and current-version fixtures. Avoid repeating pre-try rejection paths or separately implemented sanitizers. KEEP verified Company binding, independent `audit:view`, safe allowlists, deterministic mixed-source cursors, forward migrations, truthful historical fallbacks, and the passing server/UI/unit/build coverage.
- Loop 4: Independent review found public catalog sequence leakage, missing legacy role subjects, invitation issue/preflight gaps, denial audits that can mask authorization/CSRF/safe-landing results, missing reason enrichment, missing-member events misclassified by the trigger, blank/C1 text mismatches, and lost regression coverage for member version bumps/access-change presentation/catalog schema version. Tasks and design notes now require opaque public IDs, complete safe legacy/entity fallbacks, comprehensive best-effort denial boundaries, one nonblank code-point/control policy, and restored focused/live assertions. Avoid repeating raw sequence IDs, route-level bypasses, or trusting trigger entity type over action semantics. KEEP exact Company scoping, redacted allowlists, microsecond internal cursor ordering, bounded filters, UI race/auth recovery behavior, and all passing verification.

## Review Triage Log

- Blind 1 — medium, bad_spec: `::date` comparisons use the database session timezone, not the UI's promised UTC day.
- Blind 2 — medium, patch: the cursor accepts unbounded decimal IDs; PostgreSQL rejects out-of-range `bigint` with a 500 instead of a cursor error.
- Blind 3 — medium, bad_spec: searching current member names can match rows whose saved historical names are displayed instead.
- Blind 4 — medium, bad_spec: raw `reason` is searchable even when the response's safe-reason allowlist hides it.
- Blind 5 — low, patch: catalog actor combines unchecked OIDC issuer/subject strings; `verifiedIdentity` checks nonempty subject but not controls or length.
- Blind 6 — medium, bad_spec: denied role creation discards its validated attempted name, leaving the role subject unidentified.
- Blind 7 — medium, bad_spec: denied invitation issuance writes no safe intended subject despite a validated display name being available on many failure paths.
- Blind 8 — medium, bad_spec: a validated target UUID in denied member-role replacement is stored in `details` but not projected as the fallback subject.
- Blind 9 — medium, bad_spec: `company.initialized` knows `instance.company_name` at write time but records no Company entity name.
- Blind 10 — medium, bad_spec: catalog `company.activated`/`company.provision` rows are labeled identity events; the action identifies a Company event.
- Blind 11 — low, patch: `claimed` recovery-proof events are visible but absent from the outcome filter allowlist.
- Blind 12 — low, rejected: UUID role IDs are stable, relevant before/after evidence; adding historical name arrays is more complex than this usability improvement warrants.
- Blind 13 — low, rejected: lack of backward page navigation requires extra clicks, but a cursor-history state machine is disproportionate for the first bounded audit reader.
- Gap 1 — medium, bad_spec: unit tests inject presentation objects; the real PostgreSQL test does not verify trigger-generated actor/entity/before/after fields.
- Gap 2 — medium, bad_spec: UI mocks and action-only database assertions do not prove text search actually filters both stores.
- Edge 1 — medium, bad_spec: same UTC date-boundary defect as Blind 1, independently confirmed by `::date` use.
- Edge 2 — medium, patch: an empty page reached by a cursor is reported as no activity/no matches, not an exhausted page.
- Edge 3 — false: a user-entered role name is already an authorized administration display field; no app-generated credential is copied into it, and token-pattern guessing cannot establish that it is a secret.
- Blind 2.1 — medium, bad_spec: `changeMemberAccess` audits only continuity denials, so other attributable validation, not-found, stale, and infrastructure outcomes are absent.
- Blind 2.2 — low, patch: invitation-acceptance catalog audits omit a safe reason code even when one is known.
- Blind 2.3 — medium, patch: the date filter accepts year zero, which JavaScript parses but PostgreSQL rejects.
- Blind 2.4 — medium, patch: cursor timestamp validation likewise permits a PostgreSQL-invalid year-zero instant.
- Blind 2.5 — medium, bad_spec: search matches raw action identifiers rather than the transformed descriptions viewers see.
- Blind 2.6 — medium, patch: catalog Company-name search uses an unsanitized legacy value that projection can suppress.
- Blind 2.7 — medium, bad_spec: sparse legacy role and invitation rows ignore safe IDs and recorded role names that remain available in their allowlisted details.
- Blind 2.8 — medium, bad_spec: older Company initialization rows show an unknown entity even though the bound Company name is available to the reader.
- Blind 2.9 — medium, bad_spec: unconstrained legacy action/outcome text is returned without safe bounds and can become arbitrary UI content/class tokens.
- Blind 2.10 — maybe-false, rejected: leading-wildcard search may need indexing at scale, but no reachable history size or latency evidence establishes user harm; a future performance profile would settle it.
- Blind 2.11 — low, patch: page copy omits the supported `claimed` outcome.
- Blind 2.12 — low, patch: the action input lacks the server's length bound and treats a correctable invalid filter as a retryable load failure.
- Blind 2.13 — low, patch: successful filter/pagination completion has no live result announcement.
- Blind 2.14 — low, patch: story status is `in-review` while sprint tracking remains `in-progress`; final presentation must synchronize them.
- Edge 2.1 — medium, patch: invitation acceptance has a subject ID and is therefore classified as a member before the invitation action check.
- Edge 2.2 — low, patch: empty catalog issuer/subject values project as `unknown` but search does not normalize empty strings the same way.
- Edge 2.3 — medium, bad_spec: independently confirms incomplete attributable denied/failed coverage in `changeMemberAccess`.
- Gap 2.1 — medium, defer: real PostgreSQL trigger/search/grant assertions exist but cannot run without the pre-existing disposable database and TLS environment; a configured integration run is still required to settle deployment behavior.
- Gap 2.2 — medium, patch: UI tests never exercise a returned `nextCursor`, the cursor request, or the resulting second/end page.
- Blind 3.1 — medium, patch: the schema-v1 integration fixture leaves version 7 installed after dropping its function, so migration 007 is skipped and the configured suite will fail.
- Blind 3.2 — medium, bad_spec: malformed deactivation bodies are rejected in the route before the audited command boundary.
- Blind 3.3 — medium, bad_spec: missing email, malformed continuation, and invalid normalized email are rejected before invitation acceptance auditing starts.
- Blind 3.4 — medium, bad_spec: unguarded role-command rollback can replace the original infrastructure failure and prevent its audit.
- Blind 3.5 — medium, bad_spec: catalog invitation acceptance labels the identity subject as the invitation entity.
- Blind 3.6 — medium, bad_spec: Company invitation acceptance prefers member subject/name over an available invitation ID.
- Blind 3.7 — medium, patch: `to=9999-12-31` overflows its exclusive boundary into a PostgreSQL-incompatible extended year.
- Blind 3.8 — medium, bad_spec: JavaScript projection and PostgreSQL search use different Unicode length/control semantics.
- Blind 3.9 — medium, patch: a failed best-effort denial audit masks the neutral Audit Logs 403 with a 500.
- Blind 3.10 — medium, bad_spec: expired/missing authentication is rendered as a generic retry loop without a sign-in recovery action.
- Blind 3.11 — low, patch: final spec and sprint status must be synchronized at presentation.
- Edge 3.1 — medium, bad_spec: safe reasons are searched with underscores while the page displays spaces, breaking exact visible-text search.
- Edge 3.2 — low, bad_spec: unsafe/empty catalog subjects display an Unknown fallback that the SQL does not search under the same text.
- Edge 3.3 — medium, bad_spec: independently confirms the Unicode length/control mismatch between projection and SQL search.
- Edge 3.4 — medium, bad_spec: a late pending response can overwrite a newer client-side invalid-filter state.
- Edge 3.5 — low, patch: clearing an unapplied invalid form can leave the page stuck in its invalid state because filter identity does not change.
- Edge 3.6 — medium, bad_spec: independently confirms invitation-acceptance validation occurs before its audit boundary.
- Edge 3.7 — medium, bad_spec: independently confirms malformed deactivation bodies are rejected before their audit boundary.
- Gap 3.1 — medium, defer, carried: the configured live PostgreSQL/TLS run remains unavailable; its migration, trigger, search, grant, and isolation assertions are still deferred.
- Gap 3.2 — medium, patch: independently confirms the integration downgrade fixture fails to remove and restore schema version 7.
- Blind 4.1 — medium, bad_spec: raw catalog sequence IDs expose gaps from a cross-Company sequence; public entry IDs must be opaque and Company-scoped.
- Blind 4.2 — medium, bad_spec: legacy role events ignore safe `details.roleId` and `details.after.name` fallbacks.
- Blind 4.3 — medium, patch: invitation preflight omits `id`, so a known invitation subject cannot be audited on later failure.
- Blind 4.4 — medium, bad_spec: malformed invitation-issuance route bodies are rejected before `issueInvitation` can audit them.
- Blind 4.5 — false: malformed/oversized JSON is rejected before a business command payload exists; this parser-level behavior predates the story and is not an attributable Company administration change.
- Blind 4.6 — medium, bad_spec: administration, CSRF, destination, and related denial audit writes can replace stable original results.
- Blind 4.7 — medium, bad_spec: provisioning, recovery, routing, and context writers still omit known safe reason codes.
- Blind 4.8 — low, rejected: canonically equivalent Unicode strings are different exact stored values; adding database-wide normalization is unsupported complexity without demonstrated everyday harm.
- Blind 4.9 — low, patch: client search validation omits the server's control-character rejection.
- Blind 4.10 — low, patch: HTML `maxLength` counts UTF-16 units and conflicts with the server's Unicode-code-point search bound.
- Blind 4.11 — medium, bad_spec: safe attempted-name capture still uses UTF-16 length and a narrower control policy than projection/search.
- Blind 4.12 — low, rejected: bidi and zero-width format-character exclusion expands the approved control policy without a demonstrated stored value or product rule.
- Blind 4.13 — low, patch: final spec and sprint status must be synchronized at presentation.
- Blind 4.14 — low, patch: the integration upgrade checkpoint asserts catalog schema version 4 but not the new version 5.
- Edge 4.1 — medium, bad_spec: denied missing-member role assignment is classified as a role/Company rather than a member action.
- Edge 4.2 — medium, patch: independently confirms invitation preflight discovers no ID for later failure attribution.
- Edge 4.3 — medium, bad_spec: C1 controls can pass attempted-name capture but are suppressed by the reader.
- Edge 4.4 — medium, bad_spec: administration authorization audit failure can mask the denial.
- Edge 4.5 — medium, bad_spec: CSRF audit failure can mask the rejection.
- Edge 4.6 — medium, bad_spec: inactive hosted sign-in audit failure can mask access denial.
- Edge 4.7 — medium, bad_spec: forbidden-resume audit failure can lose the safe fallback destination.
- Edge 4.8 — low, patch: whitespace-only safe names render blank rather than using an honest fallback.
- Gap 4.1 — medium, patch: role-grant tests no longer prove assigned member versions are incremented.
- Gap 4.2 — medium, patch: real PostgreSQL assertions do not exercise trigger-generated access-change before/after presentation.
- Gap 4.3 — medium, defer, carried: runtime audit-read grants still require the unavailable configured PostgreSQL/TLS integration run.
- Blind 5.1 — false, rejected: the cursor is transport-opaque rather than a public entry ID; the approved design explicitly permits internal source and sequence ordering material in it.
- Blind 5.2 — maybe-false, rejected, carried from Blind 2.10: a rare search can traverse a large history, but no reachable history size or latency evidence establishes user harm; profiling a large deployed Company would settle it.
- Blind 5.3 — medium, patch: failed copy implied no related commit; the UI now says a related step may already have committed.
- Blind 5.4 — medium, patch: role-grant effective-access snapshots were dropped because they contain member/grant objects; the reader now projects a nested allowlist and the UI renders it, with secret-canary coverage.
- Blind 5.5 — low, rejected: member role UUIDs and effective grants already show the access change; capturing additional historical role names would add queries and a larger presentation contract for limited everyday benefit.
- Blind 5.6 — medium, patch: a denied existing-member access change lost its subject link after rollback; the known member ID now reaches the audit writer.
- Blind 5.7 — medium, patch: invitation preflight knew the safe display name but catalog denial projection showed only its ID; the name is now captured and passed to the catalog audit.
- Blind 5.8 — medium, patch: provisioning route-shape validation happened before its audit boundary; create and retry now audit bound attributable denials without changing their stable response.
- Blind 5.9 — medium, patch: bound workspace migration or member lookup errors could exit without an event; the context boundary now best-effort audits infrastructure failure and rethrows the original error.
- Blind 5.10 — low, rejected, carried from Blind 4.12: invisible format-character exclusion would expand the approved C0/C1 control policy without evidence of a stored or commonly encountered value.
- Blind 5.11 — false, rejected: live PostgreSQL/TLS integration passed 13/13 here, including migration, trigger snapshots, both-source search, grant and isolation assertions.
- Edge 5.1 — medium, patch: an administration database connection error before a command callback entered lacked an event; the route helper now audits that failure without duplicating command-level outcomes.
- Edge 5.2 — medium, patch: bound recovery migration or member lookup failure lacked an event; the recovery boundary now attempts a catalog failure audit and preserves the original error.
- Edge 5.3 — medium, patch: failure while marking a broken provisioning attempt failed could replace the initialization error; the writer now attempts an audit and rethrows the original error.
- Gap 5.1 — false, rejected: the review environment lacked configured inputs, but this workspace ran the disposable PostgreSQL/TLS suite successfully (13/13) after the review diff was staged.

## Design Notes

Use safe, server-owned presentation fields/snapshots for new events so later renames do not rewrite history; allowlisted legacy fallbacks may resolve current names, known Company names, recorded IDs, or recorded role names but must not claim historical names that were never captured. Invitation events keep the authenticated identity/member as actor context and use only an invitation name/ID or honest unknown-invitation fallback as the entity; member access/deactivation/role-assignment actions remain member entities even when their target row is missing. Search only the exact normalized values projected to viewers, including humanized action and reason descriptions, using one canonical nonblank Unicode code-point length and C0/C1 control-character policy in JavaScript and SQL; unsafe identities must become the same searchable visible fallback. Public entry IDs must be opaque and Company-scoped, while the opaque cursor may retain server-owned source/sequence ordering material. Compare all date/cursor bounds against PostgreSQL-representable UTC limits. Put route/preflight validation inside the attributable audit boundary; enrich every known reason and guard rollback/best-effort audit writes so authorization, CSRF, safe landing, and command errors survive unchanged. The UI must mirror code-point/control bounds without an incompatible HTML limit, explain non-retryable errors, offer sign-in recovery, sequence requests, announce completion, clear invalid state reliably, and verify cursor navigation.

## Verification

**Commands:**
- `npm run test:server` — server behavior and API edge tests pass.
- `npm run test:integration` — Company isolation and database grants pass with configured PostgreSQL.
- `npm run test:ui` — Audit Logs and shell navigation/accessibility tests pass.
- `npm run build` — production bundle builds.
