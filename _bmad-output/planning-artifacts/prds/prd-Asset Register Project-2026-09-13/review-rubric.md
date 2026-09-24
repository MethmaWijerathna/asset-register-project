# PRD Quality Review — Asset Register Project

## Overall verdict

The PRD has a coherent customer promise: accurate asset custody and routine workflows that existing staff can manage, with separate Company Instances and configurable approvals. Its 28 functional requirements cover the requested launch surface and give downstream teams a useful starting map. It is not yet a build-ready customer-launch contract: launch success has no acceptance thresholds, and the most important configurable approval, role, import, and integration behaviors still admit materially different implementations.

## Decision-readiness — thin

The PRD records consequential product-owner decisions clearly: independent Instances (§ Target users and job to be done), all seventeen areas at launch (§ First-release scope), configurable approval steps (FR-11), two-party handover (FR-14), and a named first-release integration set (FR-28). The non-goals expose some deliberate exclusions. It also honestly leaves deployment topology and provider selection to architecture (§ Open decisions), which is suitable for a chain-top PRD.

The open decisions are consequential but have no decision date, accountable product owner, or launch gate. The phrase “the pilot establishes the launch threshold” (SM-1, SM-2) defers the very criteria that would let a sponsor judge launch readiness. All seventeen areas at launch is a confirmed choice, but the document does not explain what gets traded away to preserve it or how dependencies affect a release decision. There are no `[NOTE FOR PM]` callouts at these tensions.

### Findings

- **high** Launch decision has no pass/fail rule (§ Success measures; § Open decisions) — SM-1 and SM-2 define what to observe but defer their thresholds until a pilot, while § First-release scope requires every capability. A reviewer cannot tell whether a pilot result justifies launch. *Fix:* Set provisional numerical gates or an explicit pre-launch decision gate with owner, deadline, baseline method, and rule for approving thresholds before a release candidate is accepted.
- **medium** Whole-product launch trade-off is unrecorded (§ First-release scope) — “All seventeen capability areas ... are required” is a valid owner decision, but the PRD does not state its delivery and quality cost or the consequence if a connector is unavailable. *Fix:* Add a short decision note naming the trade-off, release dependency order, and what happens if one area misses its acceptance outcome; keep the owner's all-at-launch scope intact unless they change it.

## Substance over theater — adequate

The vision is grounded in a specific operational constraint: staff manage Assets alongside other jobs (§ Vision). UJ-1, UJ-2, SM-1, SM-2, and the hidden-work counter-metric all support that premise. The security and integrity requirements are product-specific, particularly Instance isolation, custody/service precedence, and the prohibition on MDM changing custody silently (§ Cross-cutting requirements). This is substantive rather than a generic feature inventory.

The ease-of-use requirement remains an adjective until the pilot method is fixed, and the broad phrase “meaningful changes” in FR-24 risks turning the Audit log into a decorative page rather than evidence of custody and decisions. These are consequential because traceability and low staffing burden are central promises.

### Findings

- **medium** Audit coverage is undefined (§ FR-24; § Cross-cutting requirements) — “Meaningful changes” does not specify which events must be recorded; a system could omit failed or corrected approval, import, custody, role, and integration events while still claiming compliance. *Fix:* Define a minimum event matrix by domain, including actor, subject, before/after or outcome, timestamp, and whether denied attempts are in scope.

## Strategic coherence — adequate

The requirements mostly form one arc: establish a trusted register, coordinate employee custody and service, route requests through adaptable approvals, then report and exchange data (§ Vision; FR-1–FR-28). SM-1 and SM-2 test record accuracy and whether existing staff can complete work, while the hidden-work counter-metric guards against a false success. The first-release scope is deliberately broad because the product owner requested all seventeen areas, so breadth itself is not an error.

What is missing is a practical scope logic for increments: the PRD says they “may be built in separate increments” (§ First-release scope) but does not identify the dependency spine from identity and Instance isolation through custody, approvals, reporting, and integrations. This does not invalidate the thesis, but it weakens handoff to planning.

### Findings

- **medium** Increment boundaries do not follow the product thesis (§ First-release scope; § Document purpose) — the existing browser-local lifecycle slice is called out as unfinished, yet there is no explicit path from that slice to an isolated, auditable product or description of which integrated journey should become demonstrable first. *Fix:* Add a capability dependency map and one end-to-end launch scenario, without changing the confirmed requirement that every area ship at launch.

## Done-ness clarity — thin

The Acceptance outcomes section supplies at least one observable consequence for every numbered FR, and several cross-cutting constraints are precise enough to test: duplicate tags rejected, no second active Assignment, one current approver, two-sided handover, import errors by row, and no cross-Instance access. That is a solid base for story creation.

Several high-stakes behaviors still allow contradictory implementations. FR-11–FR-13 require Company-configurable Approval steps but do not say what happens to open requests when a workflow, role, reporting manager, or designated approver changes; “approval mode” is stored but never defined. FR-22 says duplicates pause for staff choice and also that valid rows import, without defining whether a file-wide pause precedes all writes or only conflicting rows. FR-28 names launch integrations but lacks observable completion criteria for connection, initial sync, resync, mismatch review, error handling, and read-only MCP access. FR-8, FR-17–FR-19, and FR-26 aggregate substantial behavior behind broad verbs such as “manage” and “track.”

### Findings

- **high** Configurable approval behavior is underspecified (§ FR-11–FR-14; § Acceptance outcomes FR-10–FR-14) — changing approval order, roles, or an approver while a request is pending can invalidate existing tasks or let an unintended person decide. “Approval mode” also lacks a definition. *Fix:* Define workflow versioning for submitted requests, allowed approval modes and approver resolution, reassignment/delegation, role-change effects, and immutable decision history; add acceptance examples for a change during an open request.
- **high** Required launch connectors lack an end-to-end done condition (§ FR-28; § Acceptance outcomes FR-26–FR-28; addendum § Confirmed launch integration shape) — naming Entra, OIDC, Intune, Jamf, and MCP does not establish what a successful connection and read-only sync/tool call prove. *Fix:* Add product-level acceptance outcomes for admin authorization/revocation, first and repeat sync, stable device matching and ambiguous matches, visible sync failures, permission-scoped MCP reads, and verification that disconnected connectors cannot access data. Leave protocol and topology choices to architecture.
- **medium** Import conflict transaction boundary is ambiguous (§ FR-22; § Acceptance outcomes FR-22–FR-23) — “the import pauses” and “valid rows import” permit a full-file hold or partial commit before staff resolves duplicates. Retry safety depends on which rule applies. *Fix:* State when valid rows commit, whether users can resolve conflicts per row, the permitted choices for same-ID matches and intra-file duplicates, and the visible summary after partial success.
- **medium** Several workflow endpoints lack observable states (§ FR-8; FR-17–FR-19; FR-26) — onboarding “what remains,” procurement “status,” department/location management, and role editing leave required fields, state transitions, and completion effects open. *Fix:* Add a concise state/field and acceptance table for these domains, especially how provisioning closes, a purchase order becomes received, and renames/deactivation affect linked records.

## Scope honesty — adequate

The PRD explicitly declares first-release scope and four non-goals. It identifies the old browser-local implementation as not customer-ready (§ Document purpose), puts unverified upload/auth implementation references in the addendum, and records architecture choices as open rather than pretending they are done. This is honest about the current state.

The document also says “Their edge cases and permissions will be refined as discovery continues” (§ Working feature requirements), yet all areas are mandatory at launch. Some behaviors introduced by the PRD, such as blocking deletion of Assets with history and mandatory migration of browser-local data, appear to be reasoned defaults rather than direct product-owner answers; they are not marked `[ASSUMPTION]` or indexed. The open-items density is manageable for a draft, but not for green-lighting stories.

### Findings

- **medium** Inferred requirements are presented as confirmed (§ FR-1; § Cross-cutting requirements) — delete/retire policy, legacy migration and repair behavior, and some access details may be sensible, but the document does not distinguish them from owner-confirmed choices. *Fix:* Mark inferred choices inline with `[ASSUMPTION: …]`, add an Assumptions Index, and assign confirmation before affected stories are approved.

## Downstream usability — adequate

The glossary gives stable names for core records, FR-1–FR-28 are contiguous and unique, UJ-1 and UJ-2 have contextual protagonists, and SM-1/SM-2 link back to requirements. Sections can generally be source-extracted by UX, architecture, and story teams. The addendum preserves named implementation references without forcing them into product-level requirements.

The acceptance outcomes group many FRs in ranges, so a story author must infer which test belongs to which FR. More importantly, several domain nouns used by the product are absent from the glossary: Company admin, Approval task, role/permission, Audit log, Instance connector, Department, Location, onboarding and offboarding. “Approval step” and “Approval task” may mean either workflow template or generated per-request work item, which affects data modeling and UX.

### Findings

- **medium** Approval vocabulary conflates configuration and execution (§ Working glossary; FR-11–FR-13) — “Approval step” is defined as a Company-configured decision, but FR-12 generates an “Approval task for each configured step” and does not define a task or workflow version. *Fix:* Define approval workflow/template, step, task, approver, decision, and approval mode as distinct terms, then use them consistently.
- **low** Grouped acceptance outcomes weaken FR traceability (§ Acceptance outcomes by requirement) — FR-15–FR-19 share one outcome despite supplier, contact, procurement, department, and location behaviors. *Fix:* Give each FR its own acceptance result or a small mapping table so story and test authors can cite one requirement without interpretation.

## Shape fit — adequate

This is a multi-stakeholder B2B product intended to feed UX, architecture, and stories, so a vision, named user journeys, product requirements, operational measures, and a glossary are appropriate. The two journeys cover the most important custody transitions and reflect the user's answers. The brownfield note correctly separates a browser-local prototype from a customer-ready product.

The journey set is thin for the scope: Company self-signup, configuring roles and approval steps, an approver processing a queue, resolving partial import conflicts, and handling an MDM mismatch involve distinct actors and failure modes. A chain-top PRD needs a few of these journeys so later UX design does not flatten them into CRUD screens.

### Findings

- **medium** Critical multi-actor journeys are missing (§ Target users and job to be done; FR-22; FR-26–FR-28) — UJ-1 and UJ-2 do not reveal the admin's Instance setup, an approver's changed-role case, an import operator's duplicate resolution, or an asset steward's review of an MDM observation. *Fix:* Add concise named-protagonist journeys for setup/permissions and import/integration reconciliation, with failure and recovery points; avoid one journey per feature.

## Mechanical notes

- FR IDs are contiguous and unique from FR-1 through FR-28. UJ-1 and UJ-2 are unique; SM-1 and SM-2 are unique. No unresolved numeric cross-reference was found.
- No Assumptions Index exists and no inline `[ASSUMPTION]` tags appear, so there is no assumption roundtrip; several inferred policies should be marked as noted under Scope honesty.
- UJ-1 names Aisha. UJ-2 says “an authorized colleague” but does not name an illustrative protagonist; give that actor a name and role if the journey is retained.
- Glossary capitalization and singular forms are broadly consistent. Extend it for Approval task, role/permission, Department, Location, Audit log, and connector; distinguish configured steps from generated tasks.
- The addendum's `UploadFile`, `ExtractDataFromUploadedFile`, and `ProtectedRoute` names are design references whose availability is explicitly unverified. Architecture should resolve them before implementation stories depend on those names.
- Required sections are present for a draft multi-stakeholder product PRD. Quantified success gates and fuller interaction journeys are the principal missing launch-level elements.
