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
| `SERVER_HOST` | Optional in code; set explicitly in production | Bind address. Code defaults to `0.0.0.0`; set `127.0.0.1` behind Cloudflare Tunnel. |
| `SERVER_PORT` | Optional in code; set explicitly | HTTP port. Code defaults to `4000`; repository Cloud configuration uses `4040`. |
| `CLOUD_FE_ORIGIN` | Optional in code; set explicitly | Exact browser FE origin for credentialed CORS. Default: `http://localhost:3030`. Production value should be `https://<admin-host>` with no path/trailing slash. |
| `BUSINESS_TIMEZONE` | Optional | Branch/configuration business timezone. Default: `Asia/Makassar`. Use an explicit valid IANA timezone. |
| `PGHOST` | Required | PostgreSQL host. Required by Prisma initialization and Prisma config. |
| `PGPORT` | Required for Prisma CLI/config | PostgreSQL port. Prisma config requires it; runtime adapter falls back to `5432`. |
| `PGDATABASE` | Required | Cloud database name. Must not be a Development database in production. |
| `PGUSER` | Required | Dedicated Cloud database role. Current source uses it for both runtime and migrations. |
| `PGPASSWORD` | Conditional | Database password. Use a secret manager or protected env; source passes it to the PostgreSQL adapter when set. |
| `PGOPTIONS` | Optional | Extra PostgreSQL connection options. Primarily used by isolated tests; leave unset in production unless explicitly reviewed. |
| `PGSCHEMA` | Test-only | Prisma config permits this only with `NODE_ENV=test` and a validated isolated schema name. Do not set for production. |
| `JWT_SECRET` | Required | HS256 administrator session signing secret. Must be at least 32 UTF-8 bytes. Generate independently from Local secrets. |
| `CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64` | Required | Base64-encoded RSA private-key PEM used for signed Local authorization/configuration artifacts. RSA modulus must be at least 2048 bits. Keep private key only on Cloud; distribute only the matching public key to authorized Local nodes. |
| `ACTIVATION_TOKEN_TTL_MINUTES` | Optional | Activation/reset token expiry. Defaults to 60 minutes; allowed integer range is 5–1440. |

## Development-only bootstrap variables

These values must not be automatically applied during PM2 startup. Current
bootstrap scripts are guarded to the exact local Development database and are
not production-capable.

| Variable | Required? | Purpose |
|---|---|---|
| `CLOUD_BOOTSTRAP_ADMIN_EMAIL` | Required for organization mapping; optional in initial seed | Initial administrator email. The seed script defaults to `admin@local.test` if omitted; always provide an explicit Development value. |
| `CLOUD_BOOTSTRAP_ADMIN_PASSWORD` | Required by `seed:accounts` | Development bootstrap password, 12–128 characters; hashed with Argon2id. Never put it in a command argument or source file. |
| `CLOUD_BOOTSTRAP_ORGANIZATION_ID` | Required by `bootstrap:organization` | Explicit organization UUID. |
| `CLOUD_BOOTSTRAP_BRANCH_ID` | Required by `bootstrap:organization` | Explicit branch UUID. |
| `CLOUD_BOOTSTRAP_ADMIN_GLOBAL_USER_ID` | Required by `bootstrap:organization` | Explicit global administrator UUID. |
| `CLOUD_BOOTSTRAP_ORGANIZATION_NAME` | Required by `bootstrap:organization` | Organization label. |
| `CLOUD_BOOTSTRAP_BRANCH_CODE` | Required by `bootstrap:organization` | Initial branch code. |
| `CLOUD_BOOTSTRAP_BRANCH_NAME` | Required by `bootstrap:organization` | Initial branch label. |

`BUSINESS_TIMEZONE` is also required by the organization bootstrap operation.
The source rejects conflicting existing IDs/mappings and does not replace an
existing administrator password. See
[`createInitialAccounts.ts`](../../cloud-be/src/scripts/createInitialAccounts.ts)
and [`bootstrapOrganization.ts`](../../cloud-be/src/scripts/bootstrapOrganization.ts).

## Cloud Frontend

| Variable | Required? | Purpose / consumer |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Required for production builds | Public Cloud API base URL, including `/api`, e.g. `https://<api-host>/api`. It is compiled into client JavaScript and is not secret. The code fallback is `http://localhost:4040/api`. |
| `NEXT_PUBLIC_SOCKET_VIP2_URL` | No current Cloud consumer found | Present in `cloud-fe/.env.example`, but not referenced by Cloud FE source. Do not configure a Cloud Socket.IO route based on this sample alone. |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Not required by current Cloud login flow | Referenced by `src/config/firebase.ts`; no import of that module was found in the Cloud FE source audit. If that module is reintroduced, provide a Firebase web-app config. These are public client values, not server secrets. |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Same as above | Firebase web-app configuration field. |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Same as above | Firebase web-app configuration field. |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Same as above | Firebase web-app configuration field. |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Same as above | Firebase web-app configuration field. |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Same as above | Firebase web-app configuration field. |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | Same as above | Firebase web-app configuration field. |

The Cloud FE's current `.env.example` sets `NEXT_PUBLIC_API_URL` to port
`4000`, which is the Local BE port. Do not copy that value for Cloud deployment.
The Cloud API code falls back to port `4040`. Set the public API URL before
building; changing `NEXT_PUBLIC_API_URL` requires a new FE build.

`cloud-fe/next.config.js` also hardcodes the remote image allowlist host
an existing hardcoded legacy-branded host for `/images/**`. It is being
retained temporarily to avoid breaking remote product images. Replace it only
after an approved production image hostname is available; changing the
allowlist requires rebuilding Cloud FE.

## Local-to-Cloud coordination

Set `CLOUD_API_URL=https://<api-host>` in the **Local BE** environment. The
Local services append `/api/...` paths. Local also requires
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
