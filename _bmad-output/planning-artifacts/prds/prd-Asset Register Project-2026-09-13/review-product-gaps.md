# PRD product gap review

Scope: `prd.md`, `addendum.md`, and the deferred-work inventory. This review reports only launch-blocking or high-impact product gaps. The PRD names all 17 requested capability areas; these findings concern rules needed to make those capabilities safe and complete for independent customer Instances.

## Verdict

The feature inventory is substantially complete, but the PRD is not yet ready to drive acceptance stories for customer-facing authentication, approvals, fulfillment, imports, or integrations. Close the five decisions below before calling the PRD launch-ready. Architecture may choose implementation mechanisms after the product behavior is settled.

## Findings

### 1. Critical — Instance creation and account binding are underspecified

**Location:** `prd.md` FR-26–FR-27 (lines 91–92), Instance isolation (line 110), Access control (line 115), and Open decisions item 3.

**Trigger:** An admin self-signs up, an invitee accepts an invitation, or a user signs in through Entra/OIDC. The PRD promises one unrelated Instance per Company and no cross-Instance account switching, but does not say how the first admin proves control of the new Instance, how an invite is bound to that Instance and email/identity, or how a federated identity maps to the correct Instance. It also leaves the minimum non-editable administrator capability unclear while allowing built-in roles and permissions to be edited.

**Required product rule:** Define the Instance bootstrap and invite/identity-binding journey, including verification, expired/replayed invitations, duplicate identities, and what happens if the sole admin loses access. Specify which admin powers cannot be delegated or removed, how role changes take effect, and whether local passwords coexist with SSO (password reset should apply only where a local credential exists). Acceptance should cover a person with an identity or invite from one Instance being unable to enter or administer another, including through direct API and connector calls.

**Consequence if omitted:** Implementations could grant the wrong Company access or leave a Company unmanageable even while nominal role and route checks pass.

### 2. High — Configurable approval rules do not define who may decide a step or how configuration changes behave

**Location:** `prd.md` FR-11–FR-13 (lines 67–69) and their acceptance outcome (line 101); `addendum.md` sample request-state note.

**Trigger:** A Company selects more than one person for a role, an approver is absent, a reporting manager changes, or the admin edits the workflow while requests are pending. “Approval mode” is retained per task but has no defined meaning. The PRD does not establish whether one of several approvers, all approvers, or a named delegate must decide; nor does it say whether in-flight requests keep the workflow version they started with.

**Required product rule:** Define step assignment and resolution (including missing manager/role), supported approval modes and quorum, delegation or reassignment, and how workflow edits affect submitted requests. Specify the visible request/task states for waiting, rejected, approved, and blocked steps, plus who can intervene in a stuck request. Acceptance should show that only the effective approver set can act and that each decision advances exactly once.

**Consequence if omitted:** Requests can stall or be approved by an unintended person; different implementations may interpret the same Company configuration differently.

### 3. High — Two-sided fulfillment lacks a disagreement and recovery path

**Location:** `prd.md` UJ-1 (line 28), FR-14 (line 70), its acceptance outcome (line 101), and Failure visibility (line 116).

**Trigger:** Staff select the wrong device, the Employee says it was not received, a handover is cancelled, or an approved request has no available Asset. The PRD requires both confirmations and an active Assignment but does not define whether custody starts at staff handover or Employee confirmation, what happens when the confirmations disagree, or how an approved request is reassigned or cancelled.

**Required product rule:** Define the fulfillment state sequence, stock reservation/selection, the custody transition point, Employee rejection or discrepancy reporting, staff correction and re-handover, and cancellation/timeout ownership. Require the request, Asset, and Assignment to agree after every transition, including retries and partial failures.

**Consequence if omitted:** An Employee may appear to hold an Asset they never accepted, or a request may remain indefinitely approved with no way to finish or correct it.

### 4. High — Partial import and conflict handling need a precise commit contract

**Location:** `prd.md` FR-22 (line 84), import acceptance (line 104), and Failure visibility (line 116); `addendum.md` upload/extraction note.

**Trigger:** A file contains valid rows, invalid rows, a match against an existing record, and duplicate keys within the file. The PRD says to pause for staff choice, then import valid rows and report failures, but does not define choices, when any row commits, whether updates are allowed, how dependencies such as Supplier or Department are resolved, or whether a corrected retry can update a previously successful row.

**Required product rule:** Specify a preview with row-level outcomes and explicit conflict actions (for example, update, skip, correct, or cancel), the point at which import begins, whether processing is row-atomic, and an import-run receipt with committed/failed/skipped counts and stable retry identifiers. Define whether duplicate keys inside the file can be merged or must be corrected. State how imported references are matched and how sensitive imported fields are permission-checked.

**Consequence if omitted:** Partial success can duplicate records or unexpectedly overwrite customer data, and staff cannot reliably reconcile the register with the source file.

### 5. High — Integration consent does not yet define data exposure and revocation behavior

**Location:** `prd.md` FR-28 (line 93), integration acceptance (line 106), Instance isolation (line 110), and Open decisions item 3; `addendum.md` confirmed integration shape.

**Trigger:** An admin enables an MDM feed or the read-only MCP interface. “Read-only” prevents mutation but still permits export of Asset, Employee, assignment, request, or audit data. The PRD does not specify which data each connector may read, whether connector access follows a service role or the calling user's permissions, what admins see before consent, or what happens to tokens and previously synced observations after disconnect.

**Required product rule:** Define a per-Instance consent screen showing requested scopes and exposed data; a least-privilege permission model for MCP resources/tools and MDM device reads; who may enable, rotate, and revoke credentials; immediate access revocation on disconnect; and a visible sync/error/reconciliation history. State which MDM identifiers can match Assets and what happens to unmatched or conflicting observations. Architecture should then select providers and protocols to satisfy those behaviors.

**Consequence if omitted:** A technically read-only connector can disclose sensitive Company information or keep accessing it after an admin believes it was disconnected.

## Coverage note

No critical/high omission was found in the requested feature inventory itself: asset lifecycle, employees, assignments, maintenance, warranties, onboarding/offboarding, suppliers and contacts, requests and approvals, procurement, departments/locations, reports, import/export, audit logs, the 12-card dashboard, administration, authentication, and the integrations hub all appear in the PRD. The deferred-work file aligns with those remaining implementation areas.
