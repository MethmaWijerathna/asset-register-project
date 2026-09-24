# Architecture spine rubric review

**Verdict:** Strong initiative spine with launch-scope coverage and a coherent modular-monolith/Company-database boundary; one high-priority status invariant should be made explicit before finalization.

## High

1. **Asset status has no single authoritative projection.** AD-5 says writes are transactional and service overrides display availability, but it does not say whether `Asset.status` is stored independently, derived from open Maintenance and active Assignment, or reconciled afterward. Two modules can therefore produce different list filters, dashboard cards, and a status pie while each follows AD-5. The PRD explicitly requires returning an Asset during service to leave it under maintenance and completing service to restore `assigned` if custody remains, `available` otherwise. **Autofix:** State a canonical precedence/projection for lifecycle display and counts (including damaged, lost/stolen, retired/disposed exceptions), require all reads to use it, and identify which commands may set exception states.

## Medium

2. **Background Instance routing is less constrained than request routing.** AD-1 forbids client-selected databases and AD-8 persists jobs, but the worker is shown with direct Company-database access and no rule for verifying the Instance on queued work. A malformed or replayed import/sync job could be routed by payload alone. **Autofix:** Require workers to resolve a persisted server-issued job's Instance through the catalog and recheck connector/permission or cancellation state before each external sync/read, with idempotent receipts for completed work.

3. **Cookie session defenses are incomplete for mutation endpoints.** AD-3 rightly chooses secure HttpOnly browser sessions, but SameSite/CSRF and OIDC callback state/nonce checks are not mentioned. Those choices bind every state-changing API and both identity modes. **Autofix:** Add a short convention requiring CSRF protection for cookie-authenticated mutations, validated OIDC state/nonce/PKCE where applicable, and session rotation after authentication or privilege change; leave library mechanics to auth stories.

## Low

4. **`[ADOPTED]` covers some recommendations that the user did not explicitly select.** In AD-3 the local/hosted identity split is adopted, while secure-cookie session mechanics are an architecture recommendation. This does not weaken the rule, but future readers may mistake all of AD-3 as a user decision. **Autofix:** Keep the rule and narrow the adoption label or note the distinction in the memlog.

## Checklist coverage

- **Real divergence points:** Company isolation, API authority, identity, cross-module transactions, approvals, imports, operations are present. High finding above is the principal missing invariant.
- **Enforceability:** AD-1 through AD-4, AD-6 through AD-8 are actionable; AD-5 needs the status projection refinement.
- **Deferred:** Vendor/framework/parser choices have decision gates before affected stories; none appears to undermine the chosen topology. Offline local identity and cloud hosted identity are both represented.
- **Current stack/brownfield:** Existing React/Vite prototype and browser-local lifecycle slice are acknowledged; no claim that demo auth or localStorage is production authority.
- **Capability coverage:** The capability map covers all seventeen requested areas and FR-1 through FR-28, including offboarding, procurement, import/export, audit, and integrations.
- **Operational envelope:** Local, AWS, Azure, PostgreSQL pooling, worker, migrations, backups, and recovery are present. There is no inherited parent spine.
