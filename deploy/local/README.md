# Local Company installation

This story adds an isolated Company and its first administrator. It deliberately opens an empty workspace; browser prototype records are not migrated, deleted, or loaded as Company data.

For application URLs, local sign-in, workspace sections, Keycloak administration, and troubleshooting, see [`ACCESS-GUIDE.md`](ACCESS-GUIDE.md).

## Decisions and prerequisites

- Node **24.21.0**, PostgreSQL **17.11**, Keycloak **26.7.3**, Express **5.1.0**, `openid-client` **6.8.1**, and `pg` **8.16.3** are pinned. SQL migrations run at startup (catalog) and before Company access, recording schema version 6.
- Keycloak supplies local OIDC authorization-code sign-in with PKCE. The API verifies issuer, audience, signature, state, nonce, and expiry. Provider roles confer no Company permissions. Invitation acceptance additionally requires the exact provider-verified work email named by the Company administrator.
- An installer verifies a person locally and approves their existing local account with the admin-only `local_approved` attribute. This does **not** assert ownership of an email address. No external identity, email, or cloud service is required after installation.
- Use the same OIDC adapter for a later hosted provider only after configuring an equivalent protected verification claim. Cloud provider deployment and federation are outside this story.
- Install Docker Desktop/Engine with Compose. Pull/build images and install dependencies while online. Store PostgreSQL backups and installer credentials securely on the local machine.

Version references: [Node releases](https://github.com/nodejs/node/releases), [PostgreSQL releases](https://www.postgresql.org/docs/release/), [Keycloak downloads](https://www.keycloak.org/downloads), [OIDC code grant](https://github.com/panva/openid-client/blob/main/docs/functions/authorizationCodeGrant.md), [Keycloak user profile permissions](https://www.keycloak.org/docs/latest/server_admin/#user-profile).

## Install

1. Copy `deploy/local/.env.example` to `deploy/local/.env`. Replace every `CHANGE_ME` value with an independent, randomly generated 32-byte hex secret. Hex avoids database URL escaping issues. Never commit this file. These are installation secrets, not administrator sign-in passwords. Keep `OIDC_RECOVERY_CLIENT_SECRET` independent from both the application OIDC client and the master installer account.
2. Create `deploy/local/certs/local.crt` and `local.key` for `localhost` (also SAN `127.0.0.1` and `::1`) with your organization's local CA or an approved local certificate tool. Keep the private key restricted to the installer and container runtime. Trust the public issuing CA in browsers and pass it as `NODE_EXTRA_CA_CERTS` when running Node on the host. Both API and provider require HTTPS; do not disable certificate verification.
3. For an isolated development machine, a short-lived self-signed certificate can be generated with OpenSSL:

   ```sh
   mkdir -p deploy/local/certs
   openssl req -x509 -newkey rsa:3072 -sha256 -nodes -days 30 \
     -keyout deploy/local/certs/local.key -out deploy/local/certs/local.crt \
     -subj /CN=localhost \
     -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1'
   ```

   Add the public development certificate to the intended browser trust through your normal local process. Renew before expiry. Do not distribute this development private key or use this configuration for a public service.
4. From the project root, run:

   ```sh
   docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml up -d --build
   ```

   If an organization-approved HTTPS inspection CA is required for npm, provide its public certificate only as an optional BuildKit secret: `docker build --secret id=npm_ca,src=/path/to/trusted-ca.pem -t assetflow-local-app -f deploy/local/Dockerfile .`, then start Compose with `up -d --no-build`. The build secret is not copied into the image. Do not disable TLS verification.

   PostgreSQL initializes two restricted owner roles and databases for the catalog and Keycloak. One application image runs a one-shot migration gate, the API, and a separate worker. The Company provisioner uses the local PostgreSQL administrative credential only for allocation/migration; workspace reads use a distinct restricted login for each Company. The API and worker share Keycloak's network namespace so its exact `https://localhost:8443` issuer works locally. Both published services bind only to the host loopback interface.
5. Open `https://localhost:8443/admin`, sign in using the installation admin, and select realm `assetflow`. In **Realm settings → User profile**, add `local_approved` with **admin-only view and edit**, no required constraint, and a single value. Keep unmanaged attributes disabled. Ensure `email`, `firstName`, and `lastName` remain optional for first-admin sign-in and recovery; an invited member must have the invitation's exact email and the installer must mark it verified after local verification. Save. Users must never be able to edit `local_approved` through account/profile pages. Alternatively run `npm run configure:local-identity` with installer-only `KEYCLOAK_ADMIN`, `KEYCLOAK_ADMIN_PASSWORD`, `OIDC_ISSUER`, and the independent `OIDC_RECOVERY_CLIENT_SECRET` environment variable to apply the profile policy and reconcile the recovery service client. Do not give the installer credentials to the request-serving API.
6. Locally verify the first administrator according to the organization's installation procedure. Create an enabled Keycloak user with a stable username, set `local_approved` to `true`, and assign a temporary strong password. Have the administrator set their own password on first sign-in. Do not delete/recreate this user when recovering access: the immutable Keycloak user ID is the OIDC subject and binding key.
7. Open `https://localhost:3443`, sign in, name the Company, and submit. A reserved database is initialized and activated, then the empty workspace appears. Record the installation administrator recovery procedure and keep an independently accessible installer account.

The provider realm imports only on first installation. Editing `realm.json` does not update an existing realm automatically. For an existing realm, add `OIDC_RECOVERY_CLIENT_SECRET` to the installation environment and run the installer-only `npm run configure:local-identity` command; it creates or reconciles `assetflow-recovery` without resetting the realm. Back up and apply other intentional configuration changes through Keycloak administration. Existing PostgreSQL volumes are never reset by the application.

## Recovery and interrupted setup

For interrupted provisioning, sign in as the original administrator and select **Retry setup** or **Check and resume setup**. The API transactionally stores the Instance reservation and a job containing only its Instance ID. The worker leases that durable row, resolves routing from the catalog, and retries with a bounded backoff; an expired lease is available to another worker after a crash. Exhausted work remains inspectable with a safe failure code, and the same retry resumes it. No repair path drops a Company database. Operational access remains denied until activation commits.

Installer-assisted identity recovery preserves the bound subject and uses a 15-minute, single-use proof:

1. Stop the API (`docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml stop api`) and verify the administrator locally. Keep the provider running.
2. In Keycloak, find that **existing** user and copy its immutable UUID. Preserve `local_approved=true`; do not delete/recreate the identity.
3. Issue one proof from a one-off API container. Set `LOCAL_RECOVERY_VERIFIED=yes` only after verification:

   ```sh
   docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml run --rm --no-deps \
     -e LOCAL_RECOVERY_VERIFIED=yes api node server/platform/recover-local.js EXISTING_KEYCLOAK_USER_UUID
   ```

   The command prints the local `/recover` address, the proof once, and its expiry. Deliver the proof directly to the verified person; do not place it in chat history, screenshots, shell history, or logs.
4. Restart the API (`docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml start api`) before the proof expires.
5. The member opens `/recover`, enters the proof and a new policy-valid password, and submits once. AssetFlow consumes the proof, changes only that bound Keycloak user's credential, logs out provider sessions, revokes application sessions and pending callbacks, and records secret-free recovery audit outcomes. Expired, replaced, or reused proof requires the installer to issue a new one.
6. Confirm the old password and old browser sessions no longer work, then sign in with the new credential and verify the same Company opens. If recovery reports a partial failure, issue a new proof; a claimed proof is never restored.

## Runtime and API contracts

Host execution requires Node 24 and `CATALOG_URL`, `PROVISIONER_URL`, `APP_ORIGIN`, `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_RECOVERY_CLIENT_ID`, `OIDC_RECOVERY_CLIENT_SECRET`, `TLS_CERT`, `TLS_KEY`. Hosted identity instead requires an HTTPS `OIDC_PROVIDER_RECOVERY_URL`. `PORT` defaults to 3443 and `HOST` defaults to `127.0.0.1`; set a non-loopback bind only behind an intentional network boundary. `APP_ORIGIN` must be a canonical HTTPS origin without a trailing slash, path, query, or fragment. Use the appropriate trusted CA bundle in `NODE_EXTRA_CA_CERTS`. `npm start` serves the built React app and API over HTTPS. `npm run dev` uses Vite's `/api` proxy; configure matching HTTPS certificates and add the development callback/origin explicitly to Keycloak if changing ports.

- `GET /api/v1/identity/start?returnTo=/workspace/overview`, `GET /api/v1/identity/callback`: verification handoff with an optional registered relative destination; callback attempts expire after 10 minutes and are consumed even on failure. Set `OIDC_PROVIDER_TYPE=hosted` for a hosted provider; hosted identities must already have an active Company membership.
- `GET /api/v1/recovery/config`, `POST /api/v1/recovery/complete`: public recovery discovery and installer-proof completion. Completion requires the exact application Origin but intentionally has no session or CSRF token; the single-use proof is its authorization and is never accepted from a URL.
- `GET /api/v1/session`: server session, CSRF token, and caller's own provisioning status. Sessions rotate on sign-in, expire after 30 minutes, and survive API restart. Cookies are Secure, HttpOnly, SameSite=Lax, and host-only.
- `GET /api/v1/health`, `GET /api/v1/ready`: liveness is process-only; readiness checks PostgreSQL and local identity after catalog and every active Company migration have succeeded. Diagnostics contain no credentials or database locators.
- `POST /api/v1/instances`: `{companyName, operationId}`; operation is a UUID idempotency key. Reusing it resumes the existing reservation. An identity cannot create or join a different Company.
- `GET /api/v1/instance/status`, `POST /api/v1/instance/retry` with `{operationId}`: safe inspection/retry. `reservationCommitted` indicates the durable allocation; `committed` indicates completed activation. Unexpected service errors report `committed: "unknown"`; inspect status before retrying.
- `GET /api/v1/workspace?destination=/workspace/overview`: caller's active Company, current permitted section, and server-filtered navigation. Active membership and grants are checked on every authenticated API request. No operational asset API is added here.
- `GET /api/v1/administration/members`, `POST /api/v1/administration/invitations`, `POST /api/v1/administration/members/:memberId/deactivate`: Company-admin member listing, seven-day invitation issue, and versioned deactivation. Invitation links are shown once; only their hashes are durable. Deactivation preserves the final effective administrator/recovery path and revokes every application session for the member.
- `POST /api/v1/invitations/prepare`, `POST /api/v1/invitations/accept`: exchange a delivered secret for a short-lived opaque sign-in continuation, then accept it using the matching verified email. Expired, replayed, mismatched, raced, or foreign-Company attempts receive the same neutral denial and grant no active routing.
- `POST /api/v1/identity/logout`: revokes the server session. Except for recovery completion and invitation preparation (each authorized by its own single-use secret), every mutation requires the exact application Origin and session CSRF token in `X-CSRF-Token`.

Database selectors in query/body/headers are denied before any operational connection and audited using only the caller's catalog mapping. Database credentials are never returned. Runtime pools have a process-wide limit of five concurrent Company connections; catalog max is five and allocation admin pool max is two. Runtime roles can read administration metadata and append audit but cannot alter memberships or connect to another Company's database.

## Verification

```sh
npm ci
npm test
npm run build
npm run test:server
npm run test:integration
npm run test:keycloak
```

For integration, use a **disposable local test cluster**. The test creates unique databases/roles and removes only those allocations at the end. Set `TEST_DATABASE_URL` to that cluster's administrative URL, `TEST_TLS_CERT`/`TEST_TLS_KEY` to a valid localhost test certificate/key, and `NODE_EXTRA_CA_CERTS` to its CA before launching Node. Run `npm run test:integration`. It exercises real database isolation, concurrent retry, interrupted activation/restart, additive Company upgrade, signed HTTPS OIDC, recovery proof replay/races, session revocation, invalid claims/signatures, CSRF, and expiry. It fails rather than silently skipping when configuration is missing.

On machines whose antivirus intercepts self-signed localhost HTTPS, run tests inside the API container using the same certificate volume and database service name. Do not disable TLS checks or trust an interception certificate globally to make a test pass.

For offline rehearsal, first cache all images and dependencies, then disconnect external network access while retaining localhost/Docker networking. Sign in with a newly approved local test user, create a Company, refresh during pending setup, verify the empty workspace, sign out/in again, restart the API, and repeat. Confirm the same Company and administrator IDs in the local database. Also rehearse invalid Company names, failed/retry presentation, keyboard-only focus/error handling, and phone-width layout. Existing `assetflowAuth` and prototype storage should remain unchanged throughout.

For an upgrade, rebuild and start Compose without deleting volumes. The one-shot `migrate` service applies the catalog first and then every active Company before API or worker health can pass. On failure, inspect `docker compose ... logs migrate`; the safe stage and Instance ID identify the repair boundary. Correct the migration or dependency and rerun `up -d`. There is no destructive automatic rollback.

After images and npm dependencies are cached, repeat the restart with external networking disabled but localhost and Docker networking intact. Verify local Keycloak sign-in, Administration, Audit Logs, current records, and new provisioning. Restart `api` and `worker` mid-job and confirm the durable lease completes the original Instance without duplicates.

### Recorded verification (2026-10-11)

- Unit/rendered suites pass: 20 library tests and 48 UI tests; the server contract and local-deployment matrix suite passes 91 tests.
- Server/HTTP contracts, the React production build, and Compose validation against `.env.example` pass.
- The schema-v6 PostgreSQL integration and actual Keycloak suites are implemented and syntax-checked, but were not executed in this host session because the disposable PostgreSQL/Keycloak endpoints and required test secrets were unavailable. Run both live commands in the configured local test cluster before release.
- Interactive browser layout rehearsal remains a local operator check because no browser was connected to this verification session.

## Operational limits

This is an administration foundation, not a completed multi-user inventory product. Catalog secrets, PostgreSQL backups, Keycloak data, and TLS keys must be protected together. Local installer access is a trusted administrative capability. Role editing, invitation revoke/reissue, reactivation, hosted deployment, scheduled migration orchestration, and tenant backup/restore tooling remain later work. Review and remediate dependency security advisories before exposing a hosted service.
