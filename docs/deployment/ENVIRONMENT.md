# Cloud Environment Variables

Version: 1.0
Last updated: 2026-12-04

The inventory below is based on Cloud source and the tracked examples. Use a
secret manager or protected process environment on the server. Never commit
production values or print secrets.

## Cloud Backend

| Variable | Required? | Purpose / consumer |
|---|---|---|
| `NODE_ENV` | Required operationally | Set to `production` for a deployment. `cloud-be/src/middleware/auth.ts` adds the cookie `Secure` attribute only in production. |
| `SERVER_HOST` | Optional in code; set explicitly in production | Bind address. Code defaults to `127.0.0.1`; keep loopback behind Cloudflare Tunnel. |
| `SERVER_PORT` | Optional in code; set explicitly | HTTP port. Code defaults to the preferred Cloud BE port `4040`; production must use the port verified free on the target server. |
| `CLOUD_FE_ORIGIN` | Optional in code; set explicitly | Exact browser FE origin for credentialed CORS. Default: `http://localhost:3030`. Staging value: `https://alvaro.planetsinemaid.com`, without a path or trailing slash. |
| `PGHOST` | Required | Private Cloud PostgreSQL host. Use a private address or loopback; never expose PostgreSQL publicly. |
| `PGPORT` | Required for Prisma CLI/config | PostgreSQL port. Prisma config requires it; runtime adapter falls back to `5432`. |
| `PGDATABASE` | Required | Dedicated Cloud environment database. Staging and production must use separate databases; never use a Development database in either hosted environment. |
| `PGUSER` | Required | Dedicated Cloud database role. Current source uses it for both runtime and migrations. |
| `PGPASSWORD` | Conditional | Database password. Use a secret manager or protected env; source passes it to the PostgreSQL adapter when set. |
| `RELAY_COUNT` | Optional | Number of relays and maximum configured tables. Defaults to 16 and must be a positive integer; use the same value in Cloud and Local. |
| `PGOPTIONS` | Optional | Extra PostgreSQL connection options. Primarily used by isolated tests; leave unset in production unless explicitly reviewed. |
| `PGSCHEMA` | Test-only | Prisma config permits this only with `NODE_ENV=test` and a validated isolated schema name. Do not set for production. |
| `JWT_SECRET` | Required | HS256 administrator session signing secret. Must be at least 32 UTF-8 bytes. Generate independently from Local secrets. |
| `CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64` | Required | Base64-encoded RSA private-key PEM used for signed Local authorization/configuration artifacts. RSA modulus must be at least 2048 bits. Keep private key only on Cloud; distribute only the matching public key to authorized Local nodes. |
| `LOCAL_CLOUD_SHARED_SECRET` | Required | Sole Local-to-Cloud request credential. Set the exact same value in Cloud and Local environments; use at least 32 random bytes. It is required for employee activation, authorization, configuration, and transaction synchronization. |
| `ACTIVATION_TOKEN_TTL_MINUTES` | Optional | Activation/reset token expiry. Defaults to 60 minutes; allowed integer range is 5–1440. |

## Bootstrap variables

These values must not be automatically applied during PM2 startup. Staging
uses `bootstrap:staging`; Development uses `bootstrap:installation`. Both are
manual, guarded commands and are not application startup behavior.

| Variable | Required? | Purpose |
|---|---|---|
| `CLOUD_BOOTSTRAP_ADMIN_EMAIL` | Optional | Initial administrator email for bootstrap. Defaults to `admin@local.test`; set the desired valid address for staging. |
| `CLOUD_BOOTSTRAP_ADMIN_PASSWORD` | Required when creating a new admin | One-time bootstrap password, 6–128 characters; hashed with Argon2id. Supply via protected, untracked environment only; never put it in a command argument or source file. |

### Production-mode staging bootstrap

For the isolated staging database `api_relay_cloud`, run
`npm run bootstrap:staging` with `NODE_ENV=production`,
`CLOUD_ENVIRONMENT=staging`, `PGHOST=127.0.0.1`, `PGPORT=5432`, and
`PGDATABASE=api_relay_cloud`. The command creates the administrator only when
absent and seeds the singleton table configuration. It never resets an existing
password or creates branches or organizations.

Run this manually after migrations, never through PM2 startup. Keep the
confirmation marker and admin password out of tracked files and PM2 config.
Keep the staging database private and verify its identity before running the
command. The confirmation marker is an operator acknowledgment, not a
replacement for that verification. Production databases are not supported by
this bootstrap flow.

## Cloud Frontend

| Variable | Required? | Purpose / consumer |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Required for hosted builds | Staging Cloud API origin: `https://alvaro-api.planetsinemaid.com`. It is compiled into client JavaScript and is not secret. Cloud FE adds `/api` when constructing RTK Query URLs. The development fallback is `http://localhost:4040`. Production API hostname is not yet specified. |
| `NEXT_PUBLIC_SOCKET_VIP2_URL` | Not used | No Cloud FE source consumer exists; no Cloud Socket.IO route is required. |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Not required by current Cloud login flow | Referenced by `src/config/firebase.ts`; no import of that module was found in the Cloud FE source audit. If that module is reintroduced, provide a Firebase web-app config. These are public client values, not server secrets. |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Same as above | Firebase web-app configuration field. |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Same as above | Firebase web-app configuration field. |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Same as above | Firebase web-app configuration field. |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Same as above | Firebase web-app configuration field. |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Same as above | Firebase web-app configuration field. |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | Same as above | Firebase web-app configuration field. |

The Cloud FE `.env.example` keeps a development-only Cloud API origin at
`http://localhost:4040`; it no longer points at the Local BE on port `4000`.
For staging builds, set `NEXT_PUBLIC_API_URL` to the exact staging API origin
above. The FE appends `/api`, matching the Cloud BE route mount. This public
value is embedded in the build, so changing it requires a new FE build. Do not
use the staging hostnames as production endpoints.

`cloud-fe/next.config.js` still hardcodes the legacy-branded remote image host
for `/images/**`. It is being retained temporarily to avoid breaking remote
product images. Replace it only after an approved production image hostname is
available; changing the allowlist requires rebuilding Cloud FE.

## Staging origins and port selection

| Staging component | Public URL | Tunnel origin |
|---|---|---|
| Cloud FE | `https://alvaro.planetsinemaid.com` | `http://127.0.0.1:<verified-cloud-fe-port>` |
| Cloud BE | `https://alvaro-api.planetsinemaid.com` | `http://127.0.0.1:<verified-cloud-be-port>` |

Preferred internal ports are Cloud FE `3030` and Cloud BE `4040`. Their
availability has **not** been checked on the target Ubuntu server. Before
deployment, inspect listening sockets and existing PM2/systemd services. If a
preferred port is occupied, do not stop its owner; choose another confirmed
free port and use it consistently in the staging PM2 configuration,
Cloudflare Tunnel origin, and health-check commands. The public URLs above
must not change.

The Cloud BE does not require a separate public-origin environment variable:
`CLOUD_FE_ORIGIN` controls its credentialed CORS allowlist, while the FE and
Local BE use the staging API URL for browser requests and synchronization.
Production hostnames and production database identity must be supplied
separately before production deployment.

## Local-to-Cloud coordination

Set `CLOUD_API_URL=https://alvaro-api.planetsinemaid.com` in the **staging**
Local BE environment when testing Cloud synchronization. The Local services
append `/api/...` paths. Production Local deployments must use the separately
approved production Cloud API hostname. Set `LOCAL_CLOUD_SHARED_SECRET` to the
same value configured on Cloud. Generate a value with at least 32 random bytes
and keep it in protected, untracked environments on both servers. Local also requires
`CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64`, containing the Cloud signing public key.
These are not Cloud BE variables; see
[`local-be/.env.example`](../../local-be/.env.example).

## Environment-file handling

- Cloud BE ignores `.env` and `.env.*.local`; keep secrets outside version
  control and restrict permissions (for example, mode `600`).
- Cloud FE ignores `.env`, `.env.local`, and `.env.*.local`. Prefer a protected
  `*.local` file or injected build environment; do not commit a production
  `.env` file.
- `NEXT_PUBLIC_*` values are public after build. Never place private keys,
  database passwords, or JWT secrets in them.
