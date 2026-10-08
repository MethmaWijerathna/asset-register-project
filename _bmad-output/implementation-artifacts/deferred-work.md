- source_spec: none
  summary: Platform authentication, protected routes, and administration.
  evidence: User selected the asset lifecycle slice first.
- source_spec: none
  summary: Onboarding, offboarding, and multi-stage requests and approvals.
  evidence: User selected the asset lifecycle slice first.
- source_spec: none
  summary: Supplier management, procurement, departments, and locations.
  evidence: User selected the asset lifecycle slice first.
- source_spec: none
  summary: Full reporting/dashboard expansion, import/export, audit logging, and integrations hub.
  evidence: User selected the asset lifecycle slice first; only existing dashboard lifecycle counts are included now.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-2-sign-in-and-resume-a-permitted-task.md`
  summary: Remove the external Google Fonts request from the local workspace or bundle the fonts with the application.
  evidence: The import predates Story 1.2, still makes an external request during offline/local use, and system fallbacks currently keep the product functional.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-2-sign-in-and-resume-a-permitted-task.md`
  summary: Add rendered component regression coverage for the complete Story 1.1 Company provisioning and retry state machine.
  evidence: PostgreSQL integration covers reservation, failure, retry, and activation, but the pre-existing React polling/form transitions still lack an end-to-end rendered lifecycle test.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-2-sign-in-and-resume-a-permitted-task.md`
  summary: Bound or coalesce repeated provisioning retry jobs before they accumulate in the process job set and catalog pool queue.
  evidence: Each authenticated retry schedules a new `provisioning.resume` promise before advisory-lock contention is resolved; repeated requests can retain an unbounded number of waiting promises. This scheduler predates Story 1.2.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-2-sign-in-and-resume-a-permitted-task.md`
  summary: Define and deploy compatible CSP, HSTS, and frame-ancestor protections for the HTTPS application.
  evidence: Current responses set cache, MIME-sniffing, and referrer headers but omit these browser controls. A safe policy must first reconcile the existing external font import and local certificate deployment behavior.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-3-recover-access-without-losing-company-administration.md`
  summary: Decide whether locally customized Keycloak password policies must be discovered and validated before a recovery proof is consumed.
  evidence: The shipped realm policy is exactly mirrored by the pre-claim validator, so no mismatch is demonstrated; evidence of a supported installation with additional policy rules would settle whether dynamic validation is required.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-3-recover-access-without-losing-company-administration.md`
  summary: Define whether disabling a member or recovery method must invalidate an already-issued 15-minute recovery proof.
  evidence: The proof remains usable after eligibility changes, but the approved intent does not establish whether the proof is a revocable grant or a capability valid until expiry; that product decision would settle the claim.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-3-recover-access-without-losing-company-administration.md`
  summary: Evaluate a Keycloak fine-grained administration design that narrows the recovery service account below the built-in `manage-users` role.
  evidence: `manage-users` is realm-scoped but permits broader user management than AssetFlow's adapter uses; confirming that Keycloak's reset-password permission plus a suitably narrow provider-session revocation mechanism covers both required operations would settle the safe replacement.

- source_spec: `_bmad-output/implementation-artifacts/spec-1-6-inspect-company-activity.md`
  summary: Run the audit migration, trigger, search, runtime-grant, and isolation assertions in the configured disposable PostgreSQL and TLS integration environment.
  evidence: The real database assertions are present in `server/tests/isolation.integration.test.js`, but this workspace has no `TEST_DATABASE_URL` or required TLS fixtures, so mocked server tests cannot settle actual PostgreSQL trigger and query behavior.
  resolved: On 2026-10-08, the disposable PostgreSQL and TLS integration suite passed 13/13, including these audit assertions.
