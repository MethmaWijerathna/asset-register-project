# Adversarial incompatible-units review

**Verdict:** Revise before finalization. The deployment and Instance boundaries are coherent, but three load-bearing domain seams still admit incompatible implementations that each satisfy the current rules.

## High — Asset lifecycle has no single canonical state rule

**Counterexample:** The Asset team stores `Asset.status = assigned` whenever an active Assignment exists and gives Maintenance a separate `is_under_service` flag. The reporting team implements the PRD's six-way status pie by classifying the same Asset as `under_maintenance` while a service record is open. Both can claim compliance with AD-5's “Service state overrides display availability,” and both can count the same committed records, yet list filtering and dashboard status counts disagree. A third team can let a staff edit set `Asset.status = damaged` while custody remains active, with no common precedence rule.

**Why the spine does not settle it:** AD-5 limits active rows and says service overrides *display availability*, but never defines whether `Asset.status` is persisted or derived, the precedence of terminal/damaged/service/custody states, or which transitions can coexist. The existing browser lifecycle code has a precedence rule, but AD-2 explicitly makes browser code non-authoritative.

**Fix:** Bind a canonical effective-status function owned by the Asset/custody module, including precedence and illegal combinations; make all lists, counts, exports, and eligibility queries use that function. State which fields are stored facts and which status is derived, and make service completion restore status from those facts rather than a stale saved value.

## High — Request handover and direct assignment can compete for the same Asset

**Counterexample:** Two request teams each record a proposed handover for the same available Asset, and one employee and staff pair confirm each. The Assignment module enforces the AD-5 unique active Assignment constraint, so the second close fails after both parties have “confirmed receipt.” Another team can use the separately permitted direct-assignment command between handover proposal and employee confirmation, producing the same mismatch. Every individual command can be transactional and audited under AD-5/AD-6, yet one request remains stuck with confirmations for an Asset already held elsewhere.

**Why the spine does not settle it:** AD-6 separates approval, fulfillment, and direct assignment, but has no shared claim/reservation state or command ordering across those paths. A uniqueness constraint at final Assignment creation is too late to protect the handover promise.

**Fix:** Give the Asset/custody module one authoritative availability/claim command used by request fulfillment, onboarding, and direct assignment. Define when the claim is acquired/released, whether competing proposals are blocked or invalidated, and require final confirmation/Assignment creation to revalidate the same claim atomically. A dispute or cancellation must release it predictably.

## High — Record ownership is not explicit at the shared feature seams

**Counterexample:** The People module owns Assignments because they link to Employees and implements offboarding returns. The Asset/custody module also owns Assignments because they determine Asset status and implements direct assignment. Both comply with AD-2 (“each server feature module owns its records”) and the capability map, which groups Assets, Employees, Assignments, Maintenance, and Warranties under “Asset/custody and people modules.” The teams can choose different Assignment schemas and each write an apparently legitimate return path. Similar ambiguity exists for approval tasks versus request workflow and for supplier-linked Purchase orders.

**Why the spine does not settle it:** AD-2 states an ownership rule but the map does not assign one owner per shared entity or command family. AD-5's single-transaction rule does not decide which module implements the transaction.

**Fix:** Add an explicit compact owner map for operational entities and authoritative mutation commands. In particular, name one owner for Assignment, Maintenance, Warranty, Asset status/eligibility, Approval task/workflow rebasing, Purchase order, and identity membership/roles. Other modules invoke owner commands or read models; offboarding orchestrates but does not directly update Assignment rows.

## Medium — Workflow rebasing needs stable step identity and decision concurrency

**Counterexample:** One request unit treats a renamed step as “the same step” by position and keeps completed approval. Another uses the step label and forces a new decision. A queued approver can decide an old task during an admin workflow edit; without a pinned workflow version or stale-task rule, either decision might count. Both units can read AD-6's “same step and approver rule” in good faith.

**Fix:** Give configured steps stable IDs and version the workflow definition. Rebase each pending request under a transaction/optimistic version check, preserve credit only on stable-step ID plus unchanged approver rule, invalidate superseded pending tasks, and reject decisions against stale task versions while retaining their audit trail.

## Recheck after spine revision

AD-5 now defines a canonical effective-status projection and transition precedence, resolving the first high finding. AD-2 plus the Record Ownership table assign each shared record one writer, resolving the third high finding. AD-6's stable step IDs, workflow versions, and stale-task rejection resolve the workflow-rebasing finding. AD-8 also closes the worker Instance-routing ambiguity.

**One high finding remains open:** AD-6 still permits competing proposed handovers and a direct assignment of the same available Asset before either handover closes. AD-5's one-active-Assignment constraint catches the collision only at final confirmation, after both parties may have confirmed. A shared Asset claim/reservation command with an atomic final recheck is still needed to make the fulfillment paths compatible.
