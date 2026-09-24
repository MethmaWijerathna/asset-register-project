---
name: Asset Register Project
description: Functional experience spine for independent Company Instances and shared asset work.
status: final
created: 2026-09-13
updated: 2026-09-13
sources:
  - ../../prds/prd-Asset Register Project-2026-09-13/prd.md
  - ../../prds/prd-Asset Register Project-2026-09-13/addendum.md
  - ../../../implementation-artifacts/spec-asset-lifecycle.md
---

# Asset Register Project — Experience Spine

## Foundation

Target: a customer-facing responsive web app for desktop and mobile browsers. The React prototype has a sidebar, header, lists, cards, dialogs, and CSS-based controls; the implemented browser-local slice covers Assets, Employees, Assignments, Maintenance, and Warranties. Its login, navigation, other screens, and data are demos: real Company isolation, roles, protected routes, service-backed records, and the flows below still need implementation. No external UI system is adopted. `DESIGN.md` owns appearance and tokens; this document owns navigation, behavior, states, and interaction. The visual shell remains provisional while core functionality is built. [ASSUMPTION: Desktop is the main workspace for bulk inventory and admin tasks; phone use must still support requests, approvals, handover confirmation, and record lookup.]

An account belongs to one independent Company Instance. Every visible list, search result, detail, export, and connector state is scoped to that Instance and the person's permissions. Never offer an Instance switcher. The prototype's “Workspace” label is informational here, not a route to another Company.

The UX handoff is measured against PRD SM-1 and SM-2: in each pilot Instance, at least 98% of sampled Asset records must match reality, and staff must complete at least 90% of common task attempts without help. A flow fails this measure if someone must reconcile records outside the product to make it appear easy.

## Information Architecture

The table below specifies target product surfaces, not routes already present in the prototype. [ASSUMPTION: Permitted staff land on Overview; employees who can see only their own work land on My Requests.] Navigation shows only authorized destinations. An unauthorized record deep link shows an access-denied state without its metadata; unauthenticated deep links go through sign-in and return to the permitted destination.

| Surface | Reached from | Primary task / destination |
|---|---|---|
| Sign up / create Instance; verify identity | Public entry | Ravi creates one Company Instance and becomes first admin. |
| Sign in; forgot/reset password; accept invitation | Public entry / invitation link | Join or regain access to the correct Instance; local reset appears only for local sign-in. |
| Overview | Landing / navigation | Twelve linked operational counts: total, available, assigned, in-maintenance, damaged, lost/stolen, retired Assets; Employees with and without Assets; active Assignments; open requests; expiring Warranties. Category bar, status pie, recent requests, and Recent Activity. |
| Assets list; create/edit; Asset detail | Navigation / linked count / search | Filter status, maintain record, inspect supplier, warranty, custody, and service links. |
| Employees list; create/edit; Employee detail | Navigation / linked count / search | Maintain directory and inspect assignment history. |
| Assignments list; assign; return | Navigation / Asset or Employee detail | Start custody or record return; follow links to both records. |
| Maintenance list; open/complete service | Navigation / Asset detail / count | Separate open service from available inventory and inspect history. |
| Warranties list; create/edit; linked Asset | Navigation / Asset detail / expiring count | Inspect live days remaining and coverage status. |
| Onboarding case | Employee detail / people workflow | Plan items, assign and hand over each, see remaining work. |
| Offboarding case | Employee detail / people workflow | Reconcile each active Assignment and revoke Instance access. |
| Requests list; new request; request detail; My Requests | Navigation / employee landing / recent request | Submit and track request, stages, fulfillment, and handover. |
| Approval Center; approval task detail | Navigation / task link | Decide current assigned step and inspect recent decisions. |
| Fulfillment / handover | Approved request detail / staff queue | Select Asset, propose handover, capture both confirmations or dispute. |
| Suppliers list; detail; create/edit; contact form | Navigation / Asset or Purchase order detail | Manage vendor and contacts; see supplied Assets. |
| Procurement list; Purchase order detail/form | Navigation / Supplier detail | Track order and link received Assets. |
| Organization: Departments and Locations | Navigation / Administration | Maintain values used in Asset records and reports. |
| Reports | Navigation / chart link | Inspect four counts and department/supplier charts; export each dataset. |
| Import / Export; import preview; import receipt | Navigation | Templates, CSV/Excel preview, conflict choice, row outcomes, retry. |
| Audit Logs | Navigation / Recent Activity | Search/filter time-ordered actions and outcomes. |
| Administration: Company, users, roles, workflow | Navigation for Company admin | Invite, edit role permissions and approval sequence; protect last admin. |
| Integrations hub; connection detail | Navigation for Company admin | Review scopes and sync state; connect/disconnect Entra/OIDC, Intune, Jamf, MCP. |

In the target product, Assets and Employees are detail hubs with navigable related records, and dashboard cards deep-link to filtered views with the same count definition. Today's dashboard has only eight displayed metrics and no filter-preserving routes. **My Requests** is a first-class target destination even though the prototype only has a shared Requests page. [ASSUMPTION: Stable page URLs and query parameters preserve list filters in copied links.] All surfaces are **spine-only** in this fast-path draft; no mockups or wireframes exist.

## Voice and Tone

Use direct labels that tell a colleague what happened and what to do next. Brand voice lives in `DESIGN.md`. Keep identifiers (asset tag, employee ID, request number) visible in confirmations and errors so busy staff can verify the subject.

| Situation | Suggested microcopy |
|---|---|
| Request waiting | “Waiting for Finance approval.” |
| No approver | “This request cannot move forward. Ask a Company admin to assign an approver for Finance.” |
| Final approval, no stock | “Approved. Waiting for an available asset.” |
| Staff proposed handover | “Awaiting your confirmation of receipt.” |
| Employee disputes handover | “Handover still open. Asset staff will resolve the reported issue.” |
| Import result | “18 rows imported, 2 skipped, 3 failed. Download failed rows.” |
| Save uncertain | “We could not save this change. Check whether it was recorded before trying again.” |

Avoid “Done” for approval when custody is pending. Distinguish **approved**, **waiting for stock**, **handover awaiting confirmation**, **disputed**, and **fulfilled**.

## Component Patterns

| Pattern | Behavioral contract |
|---|---|
| Global navigation | Show authorized destinations only. Current section and Company identity stay clear; no cross-Instance switch. |
| Search/filters | Search within permitted dataset. Expose filter, result count, clear action; dashboard links arrive prefiltered. |
| Record row/detail | Show stable ID, name, state, explicit View action; detail links related history and permitted context actions. |
| Status/warranty indicator | State appears in words; warranty includes end date and live days remaining, expiring at 30 days or less. |
| Create/edit form | Group related fields; mark required values; preserve input after errors; identify duplicate tag or employee ID. |
| Approval task | Show requester, request, step, one assigned approver, prior decisions, and consequence before Approve/Reject. Decide once. |
| Handover confirmation | Staff and requester separately authenticate and confirm the same Asset handover; the request stays open until both confirm. |
| Import preview | Show dataset, mapped columns, valid/invalid/conflicting counts and row errors; require a choice for each existing match. |
| Audit item | Show actor, action, subject, outcome, time; link if permitted; never show secrets. |
| Connector card | Show disconnected/connected/error, requested scopes, last successful sync, clear disconnect. |
| Supplier contact | Create/edit a named person on Supplier detail; keep the contact attached to that Supplier. |
| Purchase order | Show Supplier, ordered/partially received/received/cancelled state, and links to received Assets. |
| Department/Location field | Choose a current Company-managed name or physical site; renamed values remain readable on linked Assets and reports. |
| Report/chart | Show four count cards with per-dataset CSV export, vertical Assets-by-Department bars and horizontal Assets-by-Supplier bars; charts also expose values and linked data. CSV export preserves commas, quotes, and line breaks. |
| MDM observation | Separate matched, unmatched, and ambiguous Intune/Jamf devices; require staff review of ambiguity and never change custody or lifecycle state silently. |

## State Patterns

| State | Treatment and next action |
|---|---|
| Loading | Keep page identity visible; show progress/skeleton matching expected list; disable unsafe actions until current state loads. |
| Empty | Distinguish no records from no matches; offer authorized create or clear-filter action. |
| No permission | Hide inaccessible nav/actions; direct link gives neutral denial and safe return, without record metadata. |
| Session expired | Preserve unsent ordinary form content when feasible, require sign-in, return to permitted task. Never persist credentials or connector secrets in drafts. |
| Save/decision failure | State whether anything committed; retain context and allow safe retry without duplicate Assignment, decision, or handover. |
| Stale record | Say record changed; offer reload; never silently overwrite newer state. |
| Relationship repair | Ambiguous legacy links remain visible with explicit repair; never guess the intended person or Asset. |
| Approval blocked | Name missing single approver or changed step; route admin to assign/reassign; keep prior history visible. |
| Handover disputed | Mark request open, show reason and staff next action; do not start active custody. |
| Import partial success | Receipt separates committed, skipped, failed and unresolved rows; retry failures only. |
| Integration failure/disconnect | Show scope and last good sync; disconnect stops future access while preserving audit history. |

## Interaction Primitives

Use explicit verbs for state changes: **Assign asset**, **Record return**, **Open maintenance**, **Complete service**, **Approve**, **Reject**, **Confirm handover**, **Report issue**, **Start import**. A status badge is for reading, not an action. Destructive or hard-to-reverse changes name the subject and consequence before confirmation. Opening a preview never commits data.

Dialogs are one layer deep. Escape and visible Close/Cancel close the dialog and return focus to its trigger; warn before discarding a meaningful unsaved form. Keyboard submission works, errors attach to fields, and success returns to record/list with a visible outcome. [ASSUMPTION: Short record edits use dialogs; import, workflow editing, onboarding/offboarding, and disputes use full-page flows.]

Approval and fulfillment actions recheck permission/state at commit. Admin workflow edits preview which pending requests move, which matching decisions remain credited, which new decisions are required, and any missing approver. Past decisions remain readable.

## Accessibility Floor

Target WCAG 2.2 AA. Keyboard and pointer users can complete requests, approvals, import conflict choices, and both handover confirmations. Focus order follows reading order and focus is visible using `{colors.focus}`. Dialogs trap focus and restore it on close. Errors have text, field association, and alert/summary; status changes are announced without unpredictable focus jumps. Charts expose values and a linked data/list route. State never relies on color alone. State colors in `DESIGN.md` need contrast testing. Repeated actions get distinct names such as “Return asset LAP-104.”

## Responsive & Platform

| Width / situation | Behavior |
|---|---|
| Wide desktop | Persistent navigation, list/table workspace, side-by-side summary and detail where useful. |
| Compact desktop/tablet | Collapsed or drawer navigation with visible section title; forms stack before fields crowd. |
| Phone | Single-column task flow and navigation drawer; requests, approvals, handover, lookup, status fully operable; dense tables scroll or become record cards with identity and action. |

Prototype CSS already has wide/compact/phone breakpoints, but currently keeps a narrow icon rail rather than the proposed phone drawer; the responsive behaviors above still need implementation and browser verification. [ASSUMPTION: Phone uses progressive disclosure without hiding required fields or decisions.] No native mobile or offline-write experience is specified for launch.

## Key Flows

### Aisha requests a laptop

1. Aisha signs in to her Company Instance, opens **My Requests**, and selects **New request**. She sees only her own requests and assigned Assets.
2. She describes the needed laptop and submits. Request detail shows the Company's ordered steps and next assigned approver; confirmation includes a request number.
3. Her manager, Finance approver, and asset-responsible colleague each receive one task in sequence, as configured. Aisha sees progress without another employee's details.
4. After final approval, detail says **Approved — waiting for stock** or identifies the Asset chosen for handover. Staff propose handover and confirm their side.
5. **Climax:** Aisha checks the laptop tag and confirms receipt. The request becomes fulfilled and one active Assignment appears on her and the Asset's details.
6. If she reports non-receipt or damage, the request stays open for asset-responsible staff with her reason; no active custody begins until a resolved handover has both confirmations.

### A Company admin starts an Instance

1. Ravi signs up as Company admin, verifies his identity, and creates an independent Instance. Setup names the Company and makes its boundary clear.
2. He invites colleagues. Each invitation names invitee and Company, expires, and can be accepted once; an identity bound to another Instance cannot accept it.
3. He reviews editable built-in roles, edits permissions or creates a custom role, then sees who can view Assets, decide approvals, and administer users.
4. He configures approval steps in the Company's order, assigning one approver per step, and previews the resulting path.
5. **Climax:** Ravi saves a valid configuration and a new request can reach its actual first approver; the admin surface shows workflow readiness.
6. If a required step lacks an eligible approver, saving is blocked with that step named. A live edit previews pending-request changes and retained matching decisions. Removing the last effective admin or recovery path is blocked with a repair instruction.

### A colleague reconciles an import

1. Mina opens **Import / Export**, downloads the Assets template if needed, and uploads CSV or Excel.
2. Preview shows mapped columns and row counts. She inspects invalid rows and duplicate tags in the file before any write.
3. A tag matching the Instance register pauses the run. Mina chooses update, skip, or cancel for that row after seeing the proposed field changes. Duplicate tags within the file must be corrected before either conflicting row can commit.
4. Mina selects **Start import** after resolving matches. Valid rows commit independently; invalid rows do not block other successful rows.
5. **Climax:** A receipt names committed, skipped, and failed rows with reasons and a download path. Mina follows its links to verify new Assets.
6. If processing fails, the receipt says which rows committed. Retrying failures does not duplicate successful rows; unresolved matches remain explicit choices.

### Naomi closes a departing employee's custody

1. Naomi, with the required Company role, opens the departing Employee detail and starts **Offboarding**.
2. The case lists every active Assignment and Instance access state. Naomi records each Asset's return or a documented lost, damaged, or retired exception.
3. An Asset under maintenance retains its service state when return removes custody. An unaccounted Asset keeps the case open with a named next action.
4. Naomi revokes Instance access and active sessions, or records the external IdP removal handoff while verifying Instance access is gone.
5. **Climax:** The case closes only when every Asset is accounted for and Instance access is revoked; Employee and Asset histories show outcomes.
6. If a return fails, an exception lacks a reason, or access remains active, closure is blocked and the precise outstanding item stays visible.

### Asset steward records service and warranty

1. A steward opens an Asset detail, sees current custody and linked service/warranty history, and selects **Open maintenance**.
2. The Asset leaves the available pool and appears in Maintenance and the in-maintenance dashboard count, while active Employee custody remains recorded.
3. The steward records provider and dates for a Warranty. Its status and days remaining update at calendar boundaries; expiring and expired states have text labels.
4. **Climax:** On **Complete service**, the Asset returns to assigned if custody remains or available otherwise; lists, details, and counts agree.
5. Invalid dates, a second open service, or ambiguous legacy link produces an actionable error rather than a silent state change.

### Authorized colleague provisions a new employee

[ASSUMPTION: An authorized colleague owns the onboarding case; the Company may assign the role.] This flow implements PRD FR-8 without prescribing a dedicated asset team.

1. Mira opens the new Employee's detail and starts **Onboarding**; the case shows planned Assets and outstanding items.
2. She selects an available Asset for an item, records its Assignment, and completes the handover path with the Employee.
3. If a planned item is no longer needed, she cancels that item with a reason; unavailable Assets stay outstanding.
4. **Climax:** The case closes only when every item is fulfilled or cancelled with a reason, and the Employee and Asset details show the resulting custody.
5. If an Assignment fails or the Employee disputes receipt, the item stays open with the next action named; no duplicate custody is created on retry.

### Operational paths from the main navigation

These compact paths land the remaining operational surfaces without introducing new product requirements.

| Actor and entry | Path and visible result |
|---|---|
| Asset steward → Suppliers | Open Supplier detail, add or edit a contact, and return to a linked Supplier record. |
| Procurement staff → Procurement | Create an order for a Supplier, update receipt status, and link each received Asset to that order. |
| Authorized staff → Organization | Rename a Department or Location; Asset fields and Department reporting display the current name. |
| Authorized staff → Reports | Inspect count cards and both chart orientations, open the underlying filtered Assets, or export a correctly escaped dataset CSV. |
| Company admin → Integrations | Review requested scopes before consent, inspect initial/repeat sync results, resolve unmatched or ambiguous device observations, and disconnect to stop future access. |

## Open UX Decisions and Visual Handoff

- [ASSUMPTION: The present shell, font pairing, and palette remain temporary implementation choices.] Owner: product owner and UX lead; explore interactive/colorful directions after core workflows operate, then update `DESIGN.md`.
- [ASSUMPTION: Role-aware landing, stable filter URLs, phone navigation, and short-form dialogs/full-page complex flows are the initial interaction model.] Owner: UX lead; test with staff during the SM-2 pilot before locking these patterns.
- [ASSUMPTION: An authorized colleague owns the onboarding case, and desktop is the main bulk-work surface.] Owner: product owner and UX lead; confirm before onboarding and responsive stories.
- Decide notification channel, invitation delivery, and connector consent handoff. Owner: architecture and UX leads; revisit when service contracts are set, before affected stories.
- Confirm whether phone use must support bulk inventory editing beyond request/approval/handover/lookup tasks. Owner: product owner; revisit before mobile acceptance stories.

No mockups were made in fast path. Every IA surface is **spine-only** until visual exploration; `DESIGN.md` and this spine take precedence over later mockups if they conflict.
