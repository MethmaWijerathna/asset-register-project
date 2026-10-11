# Asset Register Project

AssetFlow is a multi-company asset register built with React, Vite, Express, PostgreSQL, and Keycloak. The current implementation includes isolated Company provisioning, OIDC sign-in, account recovery, member invitations, member administration, and session revocation.

## Prerequisites

- [Git](https://git-scm.com/downloads)
- [Node.js 24.21.0](https://nodejs.org/) (the required version is also recorded in `.node-version`)
- npm, included with Node.js
- [Docker](https://docs.docker.com/get-docker/) with Docker Compose for the complete local environment
- OpenSSL, or another approved tool for creating a localhost TLS certificate

Check the installed versions:

```sh
git --version
node --version
npm --version
docker --version
docker compose version
```

## Get the code

```sh
git clone https://github.com/MethmaWijerathna/asset-register-project.git
cd asset-register-project
npm ci
```

The GitHub repository is private, so GitHub will require an account with access. Use Git Credential Manager, GitHub CLI, or an SSH key; never put a personal access token in the repository or a remote URL.

## Run the frontend for development

Start Vite from the project root:

```sh
npm run dev
```

This is useful for frontend work. Features that call the API require the full local environment described below.

## Run the complete local environment

### 1. Create local environment variables

Copy the example file without editing the example itself:

**PowerShell**

```powershell
Copy-Item deploy/local/.env.example deploy/local/.env
```

**macOS/Linux**

```sh
cp deploy/local/.env.example deploy/local/.env
```

Replace every `CHANGE_ME` value in `deploy/local/.env` with a different, randomly generated 32-byte hexadecimal secret. The real `.env` file is ignored by Git and must remain private.

### 2. Create a localhost TLS certificate

Create `deploy/local/certs/local.crt` and `deploy/local/certs/local.key`. For isolated development, this OpenSSL command creates a short-lived self-signed certificate:

```sh
mkdir -p deploy/local/certs
openssl req -x509 -newkey rsa:3072 -sha256 -nodes -days 30 \
  -keyout deploy/local/certs/local.key \
  -out deploy/local/certs/local.crt \
  -subj /CN=localhost \
  -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1'
```

Trust only the public certificate using your normal local process. Never commit or distribute the private key, and do not disable TLS verification.

### 3. Start PostgreSQL, Keycloak, the migration gate, API, and worker

```sh
docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml up -d --build
```

Compose builds one application image and runs it with separate migration, API, and worker commands. The API and worker become healthy only after PostgreSQL, local identity, the catalog migration, and every active Company migration succeed. Provisioning is stored in PostgreSQL and resumes after an API or worker restart.

Open:

- Application: <https://localhost:3443>
- Keycloak administration: <https://localhost:8443/admin>

Complete the Keycloak user-profile and first-administrator setup in [deploy/local/README.md](deploy/local/README.md). Application URLs and troubleshooting are documented in [deploy/local/ACCESS-GUIDE.md](deploy/local/ACCESS-GUIDE.md).

Useful container commands:

```sh
# View status
docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml ps

# Follow logs
docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml logs -f migrate api worker

# Stop the environment without deleting its data
docker compose --env-file deploy/local/.env -f deploy/local/compose.yaml down
```

Do not add `--volumes` to the last command unless you intentionally want to remove the local database volume.

For upgrades, run the same `up -d --build` command and wait for `migrate` to complete before using the site. If migration fails, traffic and worker processing remain blocked; inspect the migration logs, repair the reported stage, and rerun without deleting `postgres-data`.

## Build and test

```sh
# Library and rendered UI tests
npm test

# Server and HTTP contract tests
npm run test:server

# Production frontend build
npm run build
```

The live integration suites need the disposable PostgreSQL, TLS, and Keycloak test configuration documented in [deploy/local/README.md](deploy/local/README.md):

```sh
npm run test:integration
npm run test:keycloak
```

## Git workflow

Pull the latest `main` branch and create a focused branch before making changes:

```sh
git switch main
git pull --ff-only
git switch -c feature/short-description
```

Review and commit your work:

```sh
git status
git diff
git add <files-you-changed>
git diff --cached
git commit -m "feat: describe the change"
```

Push the branch to GitHub:

```sh
git push -u origin feature/short-description
```

After the first push, later updates only need:

```sh
git push
```

Open a pull request on GitHub, review the checks, and merge it into `main`. Avoid committing directly to `main` for normal feature work.

### Connect an existing local folder to this repository

Use these commands only when the folder does not already have the `origin` remote:

```sh
git init -b main
git add .
git commit -m "feat: initialize project"
git remote add origin https://github.com/MethmaWijerathna/asset-register-project.git
git push -u origin main
```

Before any first push, confirm that `.env` files, certificates, private keys, build output, and dependencies are ignored:

```sh
git status --short --ignored
```

## Important files

- `src/` — React application
- `server/` — Express API, platform services, migrations, and server tests
- `deploy/local/` — Docker Compose, Keycloak, PostgreSQL, TLS, and operator documentation
- `_bmad-output/` — product planning and implementation artifacts
- `package.json` — supported commands and pinned application dependencies

## Security notes

- Never commit `deploy/local/.env`, `deploy/local/.env.access`, `deploy/local/certs/`, tokens, passwords, or private keys.
- Keep TLS verification enabled.
- Use a disposable database for integration tests.
- Review dependency advisories before exposing the service outside an isolated development environment.
