---
title: Asset Register Project
status: final
created: 2026-09-13
updated: 2026-09-13
---

# PRD: Asset Register Project

## Vision

Businesses should have one easy place to record and manage their assets and improve the workflows around them. Managing those assets should fit into existing work rather than require separate employees dedicated only to asset administration.

Ease of use is a product priority: staff who are doing other jobs should be able to understand what needs their action and complete common asset tasks without specialist training.

## First-release scope

This PRD guides product, UX, architecture, and story planning for the customer-facing Asset Register. All seventeen capability areas from the original request are required for the first customer release, though they may be built in separate increments. A browser-local asset lifecycle slice is already implemented; authentication, Instance data services, and the other capability areas still need implementation before launch.

The launch gate applies to the complete set: an area that misses its acceptance outcome delays customer release rather than disappearing from scope. Implementation should establish Instance identity and permissions first, then trusted inventory and custody, request fulfillment, reporting and data exchange, and integrations; each increment must preserve the same Instance boundary.

## Target users and job to be done

The buyer is a business that owns assets needing ongoing tracking and maintenance. Existing staff share responsibility for recording, requesting, approving, assigning, and maintaining assets as part of normal work. A Company admin controls invitations, roles, and approval configuration. Employees see their own requests and assigned Assets; other access follows Company-granted roles.

Each customer Company has an independent Instance with its own users, Asset and request data, roles, approval setup, and integrations. An account belongs to one Instance and does not switch into another. The infrastructure arrangement of Instances is an architecture decision.

### UJ-1. Aisha requests a laptop

Aisha, an Employee who needs a laptop, submits an Asset request. It needs decisions from her reporting manager, finance, and staff responsible for Assets, who may also have other jobs. Her Company chooses the number of Approval steps, the approver role at each step, and their order. After final approval, staff hand the Asset to Aisha; both staff and Aisha confirm the handover before the Asset request closes. Aisha is illustrative; the sequence and outcome reflect the intended workflow.

### UJ-2. Naomi closes a departing employee's custody

When an Employee is leaving, Naomi, an authorized staff member, opens offboarding and sees every active Assignment. She records a return or a documented lost, damaged, or retired exception for each Asset and confirms that the Employee's Instance access is revoked. Offboarding remains open while any Asset is unaccounted for or product access remains active. Local handover steps may vary by Company; this is the standard default the product owner accepted.

### UJ-3. A Company admin starts an Instance

Ravi signs up as the first Company admin, verifies control of his sign-in identity, and receives a new Instance. He invites colleagues, adjusts built-in permissions or creates roles, and sets the approval sequence before accepting requests. An expired or reused invitation cannot add a user, and an identity already bound to another Instance cannot join this one. He can see which integrations would expose which data before enabling any of them.

### UJ-4. A colleague reconciles an import

Mina uploads an Asset spreadsheet. The preview identifies valid rows, invalid rows, and a tag already in the register. She chooses whether to update or skip that matched record, then starts the import. Valid rows commit; failed rows show reasons and can be retried without duplicating successful records. A duplicate tag within the file must be corrected before either conflicting row can commit.

## Glossary

- **Company** — A customer organization that owns one independent Instance.
- **Instance** — The isolated product environment for one Company, with its own users, data, roles, workflows, and integrations; unrelated to other Instances.
- **Asset** — A tracked physical item with an asset tag and lifecycle status.
- **Employee** — A person in a Company's employee directory who can hold Assets and request them.
- **Assignment** — The dated record of an Asset being held by an Employee, active until returned.
- **Maintenance record** — The service history of an Asset, including work that temporarily removes it from the available pool.
- **Warranty** — Provider coverage for one Asset over a start and end date.
- **Asset request** — An Employee's request for an Asset and its ordered decisions.
- **Approval step** — One Company-configured decision in an Asset request's approval workflow.
- **Approval task** — One request-specific work item generated from an Approval step and assigned to one approver.
- **Role and permission** — A Company-scoped collection of grants and a specific data or action grant, respectively.
- **Department and Location** — Company-managed organizational unit and physical site referenced by Assets.
- **Audit log** — Time-ordered evidence of actions and outcomes across Company records.
- **Purchase order** — A procurement record tied to a Supplier.
- **Supplier** — A Company-managed vendor from which Assets can be acquired.

## Success measures

- **SM-1 — Record accuracy:** In each pilot Instance, randomly sample up to 50 active physical Assets, or all if fewer than 50. Compare identity, location, status, and holder against the register. At least **98%** of sampled records must match reality before launch. Validates FR-1, FR-3, FR-5, and FR-24.
- **SM-2 — Ease of routine management:** In each pilot Instance, observe staff who also have other jobs completing at least 20 common Asset, request, approval, handover, return, and maintenance task attempts without coaching. At least **90%** of attempts must finish without help before launch. Record completion time and failures for follow-up. Validates FR-1, FR-5, FR-6, FR-10 through FR-14, and FR-26.
- **Counter-metric — Hidden work:** Do not call the product successful if records appear complete only because one person has to reconcile changes manually outside the product.

## Feature requirements

These requirements define the first-release capabilities. Detailed interaction and implementation choices will be refined in UX and architecture design.

### Asset records and custody

- **FR-1 — Asset register:** Authorized staff can create, view, edit, list, filter, and delete Assets by tag, name, category, serial number, status, condition, department, and Supplier. Asset tags are unique within a Company. [ASSUMPTION: Deletion of an Asset with linked history is blocked; staff retire it instead.]
- **FR-2 — Asset detail:** An Asset detail view shows its Supplier, current and past Assignments, Maintenance records, and Warranties.
- **FR-3 — Lifecycle status:** Asset status distinguishes available, assigned, under maintenance, damaged, lost or stolen, and retired or disposed. Lists and dashboard counts use these states consistently.
- **FR-4 — Employee directory:** Authorized staff can create, view, and edit Employees with employee ID, name, email, job title, and employment status. Employee IDs are unique within a Company.
- **FR-5 — Assignment:** Authorized staff can assign an available Asset to an Employee and record its return. Each active Assignment links exactly one Asset to one Employee; history is retained after return.
- **FR-6 — Maintenance:** A dedicated Maintenance view lets authorized staff open, inspect, and complete Maintenance records. An Asset under active service is excluded from available inventory and counted separately.
- **FR-7 — Warranty:** Authorized staff can attach provider and start/end dates to an Asset. The product recomputes days remaining and shows active, expiring within 30 days, or expired with clear warnings.

### People workflows

- **FR-8 — Onboarding:** Authorized staff can start provisioning for a new Employee, select requested Assets, record each Assignment and handover, and see outstanding items. The workflow closes only when each planned item is fulfilled or explicitly cancelled with a reason.
- **FR-9 — Offboarding:** Authorized staff can start offboarding for a departing Employee, see all active Assignments, and record each Asset's return or a documented lost, damaged, or retired exception. Offboarding cannot close until every assigned Asset is accounted for and the Employee's Instance access and active sessions are revoked. Where an external IdP manages the identity, the workflow records the responsible admin's IdP removal handoff without treating it as proof of revocation inside the Instance.
- **FR-10 — Asset requests:** Employees can submit Asset requests and use a My Requests view to see only their own request status and history.
- **FR-11 — Company approval setup:** A Company can configure the number, order, and approver roles of Approval steps. Each step resolves to exactly one assigned approver; the approval mode is a single-person decision. A request cannot enter a step with no eligible approver: the Company admin must assign one. The reporting manager, finance, and asset-responsible staff form one example, not a fixed sequence. An admin's workflow edits also update requests still pending approval: completed decisions remain credited where the same step and approver rule still apply; new or changed steps require a decision. Removed steps no longer block progress, while every past decision stays in the Audit log. Completed requests retain their original history.
- **FR-12 — Approval decisions:** Submitting an Asset request generates an ordered Approval task for each configured step. An authorized approver can approve or reject the pending task with one action. Each task retains its approver role, approval mode, step name, decision, and decision time; the parent Asset request advances or ends accordingly.
- **FR-13 — Approval Center:** Approvers can see their pending queue and recent decisions. A request cannot skip a required step or be decided twice. If a required approver leaves or loses access, a Company admin can reassign that pending task with an Audit log record.
- **FR-14 — Fulfillment:** After final approval, staff select an available Asset and record a proposed handover; the requesting Employee confirms receipt. If no Asset is available, the request remains approved and waiting for stock. If the Employee reports non-receipt or damage, the request stays open and returns to asset-responsible staff for correction, replacement, or cancellation with a reason. The active Assignment starts, and the request closes, only after both parties confirm the resolved handover. Staff can replace a wrongly selected Asset before closure; repeated confirmation cannot create duplicate Assignments.

### Suppliers, procurement, and organization

- **FR-15 — Supplier directory:** Authorized staff can create, view, and edit Suppliers and inspect the Assets supplied by each.
- **FR-16 — Supplier contacts:** Authorized staff can maintain multiple named contacts for each Supplier through a separate contact form.
- **FR-17 — Purchase orders:** Authorized staff can record Purchase orders tied to a Supplier, track ordered, partially received, received, or cancelled status, and link received Assets to the order that brought them into inventory.
- **FR-18 — Departments:** Authorized staff can manage department names; the Assets by Department report uses the current names.
- **FR-19 — Locations:** Authorized staff can manage physical locations where Assets are deployed.

### Reporting, movement of data, and traceability

- **FR-20 — Reports:** A Reports page shows counts for Assets, Employees, Asset requests, and Suppliers, plus Assets by Department as vertical bars and Assets by Supplier as horizontal bars.
- **FR-21 — CSV export:** A dedicated Import/Export page lets authorized staff export Asset, Employee, Supplier, Asset request, and Purchase order datasets as correctly escaped CSV files. Each Reports count card has a one-click export for its dataset.
- **FR-22 — Import:** The Import/Export page lets authorized staff preview CSV or Excel rows before committing any. A row matching an existing Asset tag or Employee ID pauses the run until staff choose update, skip, or cancel for that row; no automatic overwrite or silent skip occurs. Duplicate keys within the file are reported as invalid until corrected. Staff then start a row-atomic import: valid rows commit independently, invalid rows fail with reasons, and referenced Suppliers, Departments, and Locations must resolve within the Instance. A receipt shows committed, skipped, and failed rows with stable row identifiers; retrying failures must not duplicate rows already committed. Import permissions apply to every field being changed.
- **FR-23 — Import templates:** Staff can download sample CSV templates for Assets, Employees, and Suppliers with columns matching the accepted import schema.
- **FR-24 — Audit log:** Asset lifecycle, Assignment, Maintenance, request, approval, handover, import, role, user-access, and integration changes create an Audit log entry with actor, entity type, entity name, outcome, description, and timestamp. Entries identify the subject and relevant before/after state without exposing secrets. Denied access and failed approval/import/integration actions record an outcome when attributable to an Instance. Authorized staff can inspect entries on a dedicated page and as Recent Activity on the dashboard.
- **FR-25 — Dashboard:** The overview shows twelve live, navigable statistics: total, available, assigned, in-maintenance, damaged, lost/stolen, and retired Assets; Employees with and without Assets; active Assignments; open Asset requests; and expiring Warranties. It also shows a category bar chart, status pie chart, recent Asset requests, and recent Audit log activity. Statistics and linked filters reflect the same underlying records.

### Accounts and integrations

- **FR-26 — Company administration:** A Company admin can manage Company settings, invite users, assign roles, create custom roles and permissions, edit the permissions of built-in roles, and configure approval workflows. Employees can see their own Asset requests and assigned Assets. Other Company data and actions require Company-scoped role permission. The Company-admin ability to recover user, role, and sign-in administration cannot be removed from the last effective admin; every access or sign-in configuration change must leave at least one active, verified identity able to administer the Instance.

  Built-in defaults are Employee (own Assets and requests), Manager and Finance (their assigned Approval steps), Asset steward (inventory and handover), and Company admin (users, roles, settings, and connectors). Company admins may edit these grants or create new roles within their Instance.
- **FR-27 — Authentication:** A Company admin can self-sign up, verify their identity, create an independent Instance, and become its first admin. Invitations are bound to that Instance and invitee identity, expire, and work only once; an identity already bound to another Instance cannot join. Users can sign in through configured local or federated methods; forgot/reset-password applies to local credentials only. Unauthenticated access to Instance pages redirects to sign-in. The last active Company admin cannot be removed or disabled until a replacement is assigned, and another Company cannot administer that Instance. Each Instance must retain a verified admin recovery path if its configured federated sign-in is unavailable.
- **FR-28 — Integrations hub:** A Company admin can connect, inspect, and disconnect supported services for that Instance. The first release supports Microsoft Entra and Instance-configured OpenID Connect sign-in, read-only Intune and Jamf device inventory sync, and an opt-in, read-only MCP interface scoped to the Instance. Connection setup shows requested data, permissions, and scopes before consent; a status view shows initial and later sync outcomes, last successful sync, and errors. Disconnecting immediately stops future sync/tool access and revokes stored grants where the provider supports revocation. MDM observations match Assets by stable device identifier or serial number; unmatched and ambiguous observations require staff review and cannot silently overwrite Asset custody or lifecycle state. MCP tools expose only approved read-only resources and enforce the requesting user's Instance and role on every call. No connector is authorized for activation in this project yet.

## Acceptance outcomes by requirement

- **FR-1–FR-3:** A new Asset appears in list and detail, duplicate tags are rejected within its Company, every defined state can be filtered, and status counts agree with the list. Detail links show the Asset's related records.
- **FR-4–FR-5:** Employee edits preserve the employee's Assignment history. An unavailable Asset cannot receive a second active Assignment; returning one records the date and updates both inventory and Employee views.
- **FR-6–FR-7:** Opening service removes an Asset from the available pool; completion restores the appropriate state. Warranty status changes from active to expiring at 30 days remaining and to expired after the end date.
- **FR-8–FR-9:** Onboarding shows outstanding provisioning and closes only when every planned item is fulfilled or cancelled with a reason; offboarding shows active custody and cannot be treated as complete while Assets are unaccounted for or the departing Employee retains Instance access or an active session.
- **FR-10–FR-14:** A requester sees only their own submissions; Company-configured steps appear in order and only the assigned approver can decide the current step. A rejection stops progress. Editing the workflow moves pending requests to the new sequence, preserves matching completed approvals, and requires decisions for changed steps without erasing history. Final approval does not mark the request fulfilled until staff handover and Employee receipt are both confirmed and the Assignment is recorded. A disputed handover remains open with an action for asset-responsible staff.
- **FR-15–FR-19:** Supplier contacts remain linked to the right Supplier; Purchase orders reference one Supplier, reflect partial and full receipt, and link received Assets; department and location changes are reflected wherever Assets use them.
- **FR-20–FR-21:** Report cards, charts, and their CSV exports use the same Company-scoped records; CSV values containing quotes, commas, or line breaks remain intact on re-import.
- **FR-22–FR-23:** Import templates match the accepted columns. Existing tag/employee-ID matches pause before writes for an explicit staff decision; duplicate keys within the file fail validation. The receipt identifies committed, skipped, and failed rows; successful rows are not re-entered when staff retry failures, and each failure identifies its row and reason.
- **FR-24–FR-25:** A committed change has an actor and timestamp in Audit logs and Recent Activity. Each of the twelve dashboard cards opens a filtered view consistent with its displayed count.
- **FR-26–FR-28:** A Company admin can configure access and connectors only for their Instance. An expired or replayed invite cannot create an account; no role, user, or sign-in edit can remove the last effective admin or their verified recovery path. Unauthenticated deep links reach sign-in, and a local password reset ends with a valid sign-in. An authorized initial and repeat MDM sync records outcomes and errors; unmatched or ambiguous device observations appear for staff review without mutating custody. MCP queries return only records permitted to the caller's role. Disconnecting immediately blocks further sync or tool reads from that Instance.

## Cross-cutting requirements

- **Instance isolation:** Each Company Instance has separate Assets, Employees, requests, approvals, reports, settings, accounts, and connector grants. An authenticated person cannot cross into another Instance through navigation, search, export, import, API, or MCP access.
- **Ease of use:** Common tasks should show the next action and completion state clearly for staff who do not work full-time on asset management. SM-2 measures whether staff can complete those tasks without help.
- **Data integrity:** An Asset's status, Assignment, Maintenance state, and dashboard counts remain consistent after changes; decisions and handover confirmations remain traceable.
- **Custody and service precedence:** Maintenance can temporarily override an Asset's available/assigned display state without erasing active Employee custody. Returning an Asset during service leaves it under maintenance; completing service restores assigned if custody remains or available otherwise.
- **Stable relationships and migration:** Related records link by stable IDs, so renaming an Asset or Employee does not break history. [ASSUMPTION: Existing browser-local customer records must be migrated without silent deletion; ambiguous legacy links remain visible for repair rather than guessed.]
- **Access control:** Requesters cannot see another Employee's requests or assigned Assets without a role that explicitly permits it. Approval actions are available only to the current step's authorized approver; Company administration is restricted to Company admins. Editing a role affects only that Company and must leave at least one active identity with effective admin access and a verified recovery path.
- **Identity binding:** An invitation, sign-in session, export, and connector token is bound to one Instance. Credentials or URLs from one Instance cannot open another Instance's data.
- **Failure visibility:** A failed save, import row, approval decision, or integration action must state whether any data was committed and what the user can retry. Repeating an action must not create duplicate Assignments, decisions, or imported records.
- **Accessible interaction:** Keyboard users can complete the same requests, approvals, forms, and handover confirmations as pointer users; status and errors are not conveyed by color alone.

## Explicit non-goals for the first release

- A user account that switches between Company Instances.
- Automatic MDM changes to an Asset's assigned Employee or lifecycle status without staff review.
- Silent import overwrites of existing Asset tags or Employee IDs.
- Activating any connector for a Company Instance before its admin authorizes that connection.

## Open decisions

1. Authentication and file-processing service choices, Instance deployment topology, and connector consent/MCP details belong to architecture and UX design. Owner: architecture/UX leads; revisit before stories are built.

## Assumptions to validate

- **FR-1 deletion rule:** Retiring an Asset with linked history preserves custody and audit evidence. Owner: product and architecture leads; confirm before Asset deletion stories.
- **Browser-local data migration:** If prototype records represent real customer data, they need a visible migration and repair path. Owner: product and architecture leads; confirm data provenance before migration stories.
