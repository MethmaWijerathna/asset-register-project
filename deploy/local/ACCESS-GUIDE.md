# Local access guide

This guide covers the local AssetFlow application, Keycloak administration, and the workspace sections currently available. Run commands from the project root.

## Stored local credentials

Local test-user credentials are stored in `deploy/local/.env.access`. This file is excluded by the repository's `.env.*` ignore rule and must remain local.

Installation secrets and the Keycloak installer password remain in `deploy/local/.env`. Do not copy either file into documentation, commits, screenshots, or messages.

The recovery client secret is a separate, realm-scoped service credential that AssetFlow uses only to validate a bound local user, change that user's password, and end that user's Keycloak sessions. Keycloak's built-in `manage-users` role is broader than those adapter operations, so protect this secret like an administrator credential. Never reuse the master installer password or the normal application client secret for recovery.

## Start the application

```powershell
docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml up -d
```

Check the containers:

```powershell
docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml ps
```

`migrate` should exit successfully, while `postgres`, `keycloak`, `api`, and `worker` should report healthy. Liveness is `GET https://localhost:3443/api/v1/health`; readiness is `GET https://localhost:3443/api/v1/ready`. A readiness failure names only the safe failing stage and, for a Company migration, its Instance ID.

After source-code changes, rebuild and restart:

```powershell
docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml up -d --build
```

## AssetFlow application

Open <https://localhost:3443> and select **Sign in**. Use `ASSETFLOW_USERNAME` and `ASSETFLOW_PASSWORD` from `deploy/local/.env.access` on the Keycloak login page.

The first approved user creates the Company workspace. After setup, the server opens the user's first permitted destination.

### Workspace sections

| Section | Direct address | Access |
| --- | --- | --- |
| Overview | <https://localhost:3443/workspace/overview> | Company administrators |
| My Requests | <https://localhost:3443/workspace/my-requests> | Company administrators and employees |
| Administration | <https://localhost:3443/workspace/administration> | Company administrators |

The server derives this navigation from the active Company membership. Typing a forbidden or stale destination does not grant access; the application returns the user to a permitted landing page.

Administration lists members and invitations, creates a seven-day single-use acceptance link, and deactivates members. Asset records, requests, role editing, reactivation, and invitation revoke/reissue arrive in later stories.

### Invite a Company member

1. In Keycloak, create or locate the intended local user, set a verified work email, and keep `local_approved=true` after local approval.
2. In AssetFlow, open **Administration**, enter the colleague's name and that exact verified email, and create the invitation.
3. Copy the acceptance link immediately. AssetFlow displays its secret only once and does not send email.
4. Deliver the link directly to the intended colleague. It expires after seven days and accepts once.
5. The colleague opens the link and signs in with the matching approved Keycloak identity. Successful acceptance creates an active Employee membership; Keycloak roles do not alter it.

An invalid, expired, replayed, mismatched, or foreign-Company invitation shows the same neutral error. Do not paste acceptance links into logs, tickets, screenshots, or the Working note.

### Sign out and resume

Use **Sign out** in the workspace navigation. Opening one of the direct addresses while signed out sends that registered path through sign-in and resumes it only when the current membership permits it.

The **Working note** accepts ordinary temporary text. It is scoped to the signed-in Company member and stored only for the current browser session. Never enter passwords, tokens, recovery codes, or other secrets there.

## Keycloak administration

Open <https://localhost:8443/admin> and use:

- Username: `KEYCLOAK_ADMIN` from `deploy/local/.env`
- Password: `KEYCLOAK_ADMIN_PASSWORD` from `deploy/local/.env`

After signing in, select the **assetflow** realm. The default **master** realm is for Keycloak administration and is not the AssetFlow user directory.

### Create another approved AssetFlow user

1. Select **assetflow** in the realm menu.
2. Open **Users** and select **Add user**.
3. Enter a stable username and the person's work email, mark that email verified only after local verification, enable the account, and create it.
4. In **Attributes**, set `local_approved` to `true`.
5. In **Credentials**, set a password and choose whether the user must change it at first sign-in.
6. Deliver an AssetFlow invitation for that exact email, then open its link in a private window and test acceptance.

Provider or Keycloak roles do not grant Company permissions. AssetFlow reads the membership stored in the Company database.

## Logs and shutdown

Follow API logs:

```powershell
docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml logs -f api
```

Follow migration and durable provisioning logs:

```powershell
docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml logs -f migrate worker
docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml exec postgres psql -U postgres -d assetflow_catalog -c "SELECT instance_id,state,attempts,max_attempts,last_error_code,updated_at FROM provisioning_jobs ORDER BY updated_at DESC;"
```

Job rows contain only an Instance ID and safe failure code. After repairing PostgreSQL, certificates, or another dependency, sign in as the original administrator and use **Retry setup**; this requeues the same allocation. Do not edit database locators, paste credentials into logs, or delete the volume.

Follow Keycloak logs:

```powershell
docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml logs -f keycloak
```

Stop the local services:

```powershell
docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml down
```

This stops leasing new work, allows the worker's current lease to finish, and retains `postgres-data`. Never add `--volumes` during normal shutdown or repair.

## Common access problems

- **Invalid continuation:** refresh the application and confirm the API container was rebuilt after the root-continuation fix.
- **Verification required:** in the `assetflow` realm, confirm the user is enabled and has `local_approved=true`.
- **Wrong credentials:** the Keycloak installer account is for `/admin`; the AssetFlow application uses a user from the `assetflow` realm.
- **Certificate warning:** trust the local development certificate or proceed only when you recognize this local installation.
- **Service unavailable:** check `docker compose ... ps` and then inspect the API and Keycloak logs.
- **Migration gate failed:** inspect `migrate` logs for the catalog or safe Company Instance stage, repair that stage, and run `up -d` again. There is no automatic destructive rollback.
- **Provisioning exhausted retries:** inspect `provisioning_jobs`, repair the dependency, then use **Retry setup** to requeue the same Instance.

## Verification commands

```powershell
npm test
npm run test:server
npm run build
```

The PostgreSQL integration and real Keycloak suites require the configured Docker test environment described in `deploy/local/README.md`.

## Offline and upgrade rehearsal

While online, build the application image and pull the pinned PostgreSQL and Keycloak images. Disconnect external networking while retaining localhost and Docker networking, then restart the bundle. Confirm local sign-in, existing Company records, Audit Logs, and a new provisioning job all work. Restart `api` and `worker` during provisioning and confirm the same Instance completes once.

Before an upgrade, back up according to local policy. Rebuild and start without removing volumes, verify `migrate` completes, confirm `/api/v1/ready`, and check existing records. To rehearse a failure, use a disposable copy: make a Company migration fail, confirm API/worker readiness stays blocked with a safe stage, restore the valid migration, and rerun successfully. Never test failure by deleting `postgres-data`.
