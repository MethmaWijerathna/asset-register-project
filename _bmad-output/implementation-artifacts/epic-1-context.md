# Epic 1 Context: Secure, accountable Company workspace

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Let a verified Company admin create an isolated Instance, invite colleagues, configure access, retain a working recovery path, and inspect attributable activity. Establish the identity, permission, audit, and operational boundaries that all later features share. The same product must support offline local sign-in and core records as well as hosted identity on AWS and Azure.

## Stories

- Story 1.1: Create an isolated Company Instance
- Story 1.2: Sign in and resume a permitted task
- Story 1.3: Recover access without losing Company administration
- Story 1.4: Invite and manage Company members
- Story 1.5: Configure Company roles and permissions
- Story 1.6: Inspect Company activity
- Story 1.7: Run a Company workspace on a local server
- Story 1.8: Run a Company workspace on AWS
- Story 1.9: Run a Company workspace on Azure
- Story 1.10: Restore one Company without crossing into another

## Requirements & Constraints

- A verified identity belongs to exactly one Instance in the catalog. Reject attempts to join another without disclosing either Company's records or account details. Every read, command, export, background job, and integration must preserve this boundary.
- Provisioning must survive failure and retry without duplicate databases or first administrators. Expose pending, active, and failed states with an actionable retry path.
- Company permissions govern every server access, including subject ownership. Provider claims and hidden navigation do not grant access. Role revocation takes effect on the next API access; deactivation revokes application sessions.
- Invitations bind the intended verified identity and Company, expire, and permit one acceptance. Local recovery uses verified, expiring, single-use proof and revokes prior sessions; federated credential recovery belongs to the provider. Local sign-in and recovery must work without internet.
- All user, role, and sign-in changes preserve at least one active verified effective administrator and a working recovery path. Block removal with a precise repair instruction.
- Built-in roles are editable: Employee owns requests and assigned Assets; Manager and Finance decide assigned approval steps; Asset steward manages inventory and handover; Company admin manages users, roles, settings, and connectors. Custom roles remain Company-scoped.
- Audit committed actions and attributable denied or failed attempts with actor, subject, outcome, relevant before/after context, and UTC time. Audit access is permission-controlled; credentials, recovery material, bearer tokens, and connector secrets never appear in browser storage, logs, or audit.
- Failures must identify whether data committed and how to retry or repair. Stale writes cannot silently overwrite newer state. Per-Company migrations and logical restore must be demonstrably recoverable independently of other Companies.

## Technical Decisions

- Retain React/Vite and use one Node.js modular API plus a worker from the same codebase. The API authorizes and commits product state; browser-local records are not authoritative. Feature modules expose owner commands and queries rather than allowing other modules to write their tables.
- Use a small shared PostgreSQL catalog for Instance ID, lifecycle, database locator, and identity binding, with one operational PostgreSQL database per Company. Resolve routing only from verified session identity and the catalog, never a caller-supplied Instance or database selector. No operational cross-Company query or transaction exists.
- Both offline local identity and cloud hosted identity implement one OIDC adapter validating issuer, audience, signature, state, nonce, and PKCE. Bind the verified subject to an active Company member. Use rotated secure HttpOnly cookie sessions and CSRF protection for mutations.
- Choose and record local and hosted identity implementations, federation/recovery mechanics, API framework, and migration library before affected integration or parallel server modules are committed. Existing platform-auth references are not confirmed services. Upgrade and pin development/CI to Node.js 24 before server foundation; architecture seeds Node.js 24.21.0 and PostgreSQL 17.11.
- Administration owns membership, roles, permissions, and invitations. Platform owns catalog, session binding, append-only audit, migrations, outbox, and jobs. Commit business changes and audit/outbox records in one Company transaction; separately persist attributable failed/denied attempts.
- Use stable UUID resource IDs, versioned `/api/v1` routes, UTC instants, idempotency keys for duplicable commands, and stable error codes with field details and commit outcome.
- Deploy the same application artifact locally, on AWS, and on Azure without provider-specific business logic. PostgreSQL stores durable jobs; workers route verified Instance IDs through the catalog. Cap connection pools, expose migration/job failures, and test per-Company logical backup/restore; server snapshots alone are insufficient. Cloud service/region choices remain open until deployment.

## UX & Interaction Patterns

- Keep Company identity and current section visible; show only permitted destinations and no Instance switcher. Unauthorized deep links return a neutral denial without record metadata. After sign-in, return only to a currently permitted task; provisionally staff land on Overview and own-work Employees on My Requests.
- Setup names the Company and makes its boundary clear. Forms group fields, mark requirements, preserve input on validation errors, and present one clear primary action. Preserve ordinary unsent text through session expiry where feasible, never secrets.
- Keep page identity while loading. Distinguish no records, no matches, no permission, expired session, failed/uncertain save, and stale record with an explicit next action. Audit rows show actor, action, subject, outcome, and time with permitted detail links.
- Retain the provisional visual shell and DESIGN tokens; defer colorful visual exploration. Target WCAG 2.2 AA with keyboard completion, visible focus, field-associated errors, announced outcomes, and verbal states. Dialogs use one layer, trap and restore focus, and support Escape/Close/Cancel. Responsive navigation moves from persistent desktop navigation to compact/drawer and phone single-column task flows.

## Cross-Story Dependencies

Provisioning establishes the catalog, Company database, first verified membership, and audit foundation used by sign-in, recovery, invitations, and role administration. Deployment and restore stories operate the same identity and database boundaries. Later inventory, request, reporting, import, and integration epics extend these permission and audit contracts; later dashboard work consumes the permitted recent-activity query. Inspect prototype records for real customer data before any migration, preserving backups and stable links and surfacing ambiguous relationships for human repair.
