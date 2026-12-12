# Cloud Architecture

Version: 2.0
Last updated: 2026-12-05

## Components and trust boundaries

```text
Browser
  |
  | HTTPS, Cloud admin session cookie
  v
Cloudflare DNS / edge
  |
  | Cloudflare Tunnel (outbound tunnel from the server)
  +------------------------------+
  |                              |
  v                              v
Cloud FE :<verified-port>   Cloud BE :<verified-port>
Next.js                    Express /api
                                 |
                                 | Prisma 7 + @prisma/adapter-pg
                                 v
                         Private PostgreSQL :5432

Cashier computer (independent)
  Local FE :3000 <-> Local BE :4000 <-> Local PostgreSQL
                             |
                             | outbound HTTPS, enrolled-device authenticated
                             v
                      Cloud BE public API
```

Preferred staging ports are Cloud FE `3030` and Cloud BE `4040`; their
availability on the Ubuntu server is unverified. Confirm selected ports before
publishing routes. Staging hostnames are
`alvaro.planetsinemaid.com` and `alvaro-api.planetsinemaid.com`.

## Responsibilities

Cloud is the central authority for administrator authentication, employee
authorization snapshots, the single Local installation, configuration
releases, transaction ingestion, and sales reports. It does not manage
organizations or branches.

Local remains an independent cashier application and the source of truth for
local transactions and offline operation. Local performs printer, serial,
relay, and other physical hardware work. Cloud does not control that hardware.

Cloud and Local use independent PostgreSQL databases, Prisma schemas, migration
histories, and signing-key roles. Never configure Cloud to use the Local
database or Local signing secret.

## Request flows

### Cloud administrator

1. The browser loads Cloud FE at `/` and signs in at `/auth/signin`.
2. Cloud FE sends requests to `NEXT_PUBLIC_API_URL`; the expected API base path
   is `/api`.
3. Cloud BE issues the `cloud_session` cookie after successful admin login.
   The cookie is host-only, HttpOnly, SameSite=Strict, valid for 12 hours, and
   marked Secure when `NODE_ENV=production`.
4. Protected user, pricing/configuration, and report routes validate
   the cookie, active administrator, session epoch, and required permission.

For staging, the sibling HTTPS hosts are `alvaro.planetsinemaid.com` and
`alvaro-api.planetsinemaid.com`; they are same-site under
`planetsinemaid.com`. Production hostnames have not been provided. In either
environment, the FE sends credentialed requests, and `CLOUD_FE_ORIGIN` must
exactly equal that environment's FE origin. The Secure cookie is host-only
with no explicit `Domain` attribute.

### Cloud-to-Local

Local requests authorization snapshots and signed configuration from Cloud
using an enrolled RSA device key. An administrator issues a short-lived,
single-use enrollment code; Local claims it with its public key and signs
subsequent requests with short-lived assertions. Relevant routes include:

- `POST /api/auth/authorization-sync`
- `GET /api/sync/configuration`
- `POST /api/sync/configuration/ack`

Cloud signs authorization/configuration payloads with the RSA private key
configured by `CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64`. The corresponding
public key must be securely configured on Local. User and grant changes are
versioned and applied by Local synchronization; offline authorization leases
are enforced on Local. New employee accounts are active immediately; Cloud
hashes the administrator-provided initial password and includes its verifier
only in the signed authorization snapshot for the Local installation. Local
installs that verifier only when no local credential exists, so an employee's
later password change on Local is retained.

### Local-to-Cloud

Local sends transaction events to `POST /api/sync/events`. Cloud verifies the
active enrolled device key and processes events idempotently within the single
installation. Local communicates with the Cloud API over HTTPS outside local
development; configure Local's `CLOUD_API_URL` to the public API origin without
the `/api` suffix. The Local service appends the Cloud route paths.

Cloud does not need an inbound connection to a cashier computer.

## API routes relevant to deployment

All routes below are mounted below `/api`:

| Route | Purpose | Authentication |
|---|---|---|
| `POST /auth/login` | Cloud administrator login | Credentials |
| `POST /auth/logout` | Revoke administrator session | Cookie if present |
| `GET /auth/me` | Current administrator | Cloud session cookie |
| `GET /auth/users`, `POST /auth/users`, `PATCH /auth/users/:globalUserId` | User management | Admin session + `users:manage` |
| `POST /auth/users/:globalUserId/activation` | Issue password reset credential | Admin session + `users:manage` |
| `POST /auth/users/:globalUserId/password-reset` | Issue password reset credential | Admin session + `users:manage` |
| `POST /auth/devices/enrollment` | Issue one-time device enrollment code | Admin session + `users:manage` |
| `POST /auth/devices/claim` | Register Local device public key | Single-use enrollment code |
| `POST /auth/authorization-sync` | Signed authorization snapshot | Enrolled device assertion |
| `POST /sync/events` | Receive transaction events | Enrolled device assertion |
| `/sync/configuration` and `/sync/configuration/ack` | Download/ack releases | Enrolled device assertion |
| `/configuration/releases...` | Publish/read releases | Admin session + `pricing:manage` |
| `GET /reports/sales` | Organization-scoped sales report | Admin session + `reports:read` |
| `POST /auth/register` | Public registration | Disabled; returns HTTP 410 |

The Cloud BE does not currently register a `/health` endpoint. Do not configure
a health monitor to expect one.

## WebSockets and public registration

No Cloud Socket.IO server or WebSocket route is registered in the current Cloud
BE. Cloudflare WebSocket routing is therefore not a current requirement.

The Cloud FE has an `/auth/signup` page, but the backend registration route
returns `410 PUBLIC_REGISTRATION_DISABLED`. Initial user creation is
administrator-only.

## Source references

- [Cloud BE app and CORS setup](../../cloud-be/src/app.ts)
- [Cloud API routes](../../cloud-be/src/routes/authRoutes.ts)
- [Sync, configuration, and report routes](../../cloud-be/src/routes/syncRoutes.ts)
- [Cloud session and sync-node middleware](../../cloud-be/src/middleware/auth.ts)
- [Cloud Prisma schema](../../cloud-be/prisma/schema.prisma)
- [Cloud FE API clients](../../cloud-fe/src/lib/redux/api/auth.ts)
- [Local Cloud API client configuration](../../local-be/src/services/syncWorker.ts)
