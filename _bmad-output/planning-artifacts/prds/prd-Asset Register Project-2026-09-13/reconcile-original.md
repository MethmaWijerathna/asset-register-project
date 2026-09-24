# Reconciliation against the original 17-part request

Input: the product owner's original 17-part asset-register request in the conversation, read alongside the later answers about Company Instances, approvals, handover, roles, imports, and launch integrations. Compared with `prd.md` and `addendum.md` in this directory on 2026-09-13. This is a requirements trace, not a prose review.

## Coverage by original area

| Original area | Current coverage | Remaining distinction |
| --- | --- | --- |
| 1. Asset lifecycle | PRD FR-1–FR-3 and acceptance outcomes cover CRUD, fields, statuses, filtering, related detail, and counts. | No material gap. |
| 2. Employees | FR-4, FR-5, FR-25 cover directory, detail, status, and assignment-aware counts. | No material gap. |
| 3. Assignments | FR-5 and acceptance outcomes cover active custody and returns. | No material gap. |
| 4. Maintenance | FR-6 covers service records, availability, and dashboard count. | **Gap G1:** no explicit dedicated maintenance view separating service work from available inventory. |
| 5. Warranties | FR-7 covers linked dates, provider, remaining time, classification, and warnings. | No material gap. |
| 6. Onboarding/offboarding | FR-8–FR-9 cover provisioning, returns, and accepted default exception handling. | No material gap. |
| 7. Suppliers | FR-15–FR-16 and FR-20 cover directory, detail, separate contacts, and supplier report. | No material gap. |
| 8. Requests/approvals | FR-10–FR-14 cover configurable ordered approvals, task data, queue, decisions, and dual-confirmed fulfillment. | **Gap G2:** the PRD does not explicitly require approval tasks to be generated for every request or a distinct My Requests view; it specifies the equivalent approval behavior and own-request access in broader terms. |
| 9. Procurement | FR-17 and FR-21 cover Purchase orders, Suppliers, and export. | **Gap G3:** the acquisition trail from a Purchase order to received/created Assets is not specified. |
| 10. Organization | FR-18–FR-19 cover Departments and Locations. | No material gap. |
| 11. Reporting | FR-20–FR-21 cover four cards, dataset exports, and both chart orientations. | No material gap. |
| 12. Import/export | FR-21–FR-23 cover five exports, CSV/Excel import, partial success, conflict choice, errors, and templates. Addendum preserves the named upload/extraction integrations. | **Gap G4:** a distinct Import/Export page is not stated, although the operations are specified. |
| 13. Audit logs | FR-24 covers entity/actor/description/timestamp, dedicated page, and dashboard feed. | No material gap. |
| 14. Dashboard | FR-25 covers the confirmed 12 cards, links, two charts, and two lists. Addendum preserves the parallel-load design note. | No material gap. |
| 15. Administration | FR-26–FR-27 cover settings, user access, and first-admin creation. | No material gap. |
| 16. Authentication | FR-27–FR-28 cover sign-in, registration, reset, route gating, and launch identity providers. Addendum preserves `ProtectedRoute` and platform-provider design references. | No material gap. |
| 17. Integrations | FR-28 covers the hub, customer authorization, Entra/OIDC, read-only Intune/Jamf, and read-only MCP. | No material gap. |

## Substantive gaps to resolve

- **G1 — Maintenance work surface.** Original request: “A dedicated maintenance view separating assets under service from the available pool.” FR-6 defines behavior and FR-25 a count, but neither requires that distinct view. Add a requirement for a Maintenance page/list with active and historical service records, asset links, and clear available-versus-under-service separation. This matters to staff finding and completing work.
- **G2 — Request work surfaces and generated tasks.** Original request calls for approval tasks generated per request and a “My Requests” filtered view. FR-10–FR-14 imply much of the behavior but leave creation timing and distinct requester navigation unspecified. State that submission materializes the configured ordered task set (or an equivalent durable representation), and that employees have an accessible My Requests view filtered to their submissions. Preserve the later decision that steps, roles, and order are Company-configurable.
- **G3 — Purchase-order acquisition trail.** Original says procurement tracks asset acquisition and ties it to Suppliers. FR-17 ties orders to Suppliers but does not say how an order relates to Assets received under it. Specify whether authorized staff can associate one or more received Assets with a Purchase order and see that relationship from order and Asset detail; leave matching details for design.
- **G4 — Import/Export work surface.** The original explicitly names an Import/Export page. FR-21–FR-23 define operations but not a single page where staff choose a dataset, download templates, upload files, resolve duplicates, and inspect row failures. Make that surface explicit so the complete workflow is easy for staff with other jobs.

## Later decisions that correctly supersede or refine the original

- The fixed approval status names and manager → IT → asset-admin example in the first request are sample workflow data. Company admins must configure steps, count, roles, and order. The later user example includes reporting manager, finance, and asset-responsible staff.
- Each Company is its own unrelated Instance. Its admin self-signs up, controls access, and can edit built-in roles and create custom roles/permissions. There is no cross-Instance account switch.
- A final approval is not request completion: staff handover and Employee receipt must both be confirmed.
- Import valid rows and report failed rows, but pause for staff choice on existing asset-tag or employee-ID matches before deciding update or skip.
- All 17 areas are in launch scope. The launch integration set is Entra/generic OIDC sign-in, read-only Intune/Jamf inventory sync, and an opt-in read-only MCP interface, all authorized per Instance.
- The specified twelve dashboard cards in FR-25 were explicitly confirmed by the product owner.
