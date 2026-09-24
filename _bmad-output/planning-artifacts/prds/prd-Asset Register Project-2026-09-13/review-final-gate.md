# Final product-gap gate — Asset Register Project

## Verdict

No critical launch blocker remains in the 17-area feature scope. The current PRD is substantially decision-ready: it now defines measurable pilot gates, Instance isolation, one approver per step, migration of pending approvals, disputed handover, row-level import recovery, and connector consent/revocation. Two high-impact access policies need an explicit product rule before the affected acceptance stories are signed off.

## High-impact findings

1. **Admin permissions can be edited into a lockout** (FR-26–FR-27; Cross-cutting requirements, Access control). A Company admin may edit built-in role permissions, including the Company admin role, while FR-27 protects only against removing or disabling the last *named* admin. An admin could strip the last effective user/role-management grant, leaving an active admin account unable to recover the Instance; a federated sign-in outage raises the same recovery question. **Fix:** Specify an irreducible Company-admin recovery capability and require at least one active identity with effective admin access after every role, user, or sign-in configuration change. Define the visible recovery owner when that identity cannot sign in; architecture can choose the mechanism.
2. **Offboarding does not account for product access** (FR-9, FR-26–FR-27; UJ-2). The Asset return/exception workflow can close while a departed Employee retains a valid Instance account and sessions. **Fix:** State whether offboarding disables product access itself or requires a tracked identity-admin/IdP handoff, when access ends, and what evidence allows the workflow to close. Keep the confirmed Asset return and exception rules intact.

## Mechanical and scope checks

- FR-1–FR-28, UJ-1–UJ-4, and SM-1–SM-2 are each contiguous and unique; cited FR ranges resolve.
- Both inline `[ASSUMPTION]` markers appear in the Assumptions to validate section. There are no `TBD`, `TODO`, or `[NOTE FOR PM]` markers.
- The four journeys have named protagonists. The pilot success measures have numerical thresholds and a counter-metric. The remaining Open decisions assign architecture/UX ownership and a revisit point; they concern mechanisms, not unresolved product scope.
- The addendum correctly keeps named platform integrations and protocol references separate from product behavior. No previously reported high-impact approval, fulfillment, import, or connector gap remains in the current PRD.

## Resolution

Both high-impact findings were addressed in the PRD after this review. FR-26–FR-27 and Access control now protect the last **effective** admin and require a verified recovery path independent of optional federated sign-in. UJ-2, FR-9, and its acceptance outcome now keep offboarding open until Instance access and sessions are revoked, with external IdP removal tracked as a separate handoff. No high-impact product gap remains from this pass.
