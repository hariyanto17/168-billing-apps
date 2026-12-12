# Cloud Deployment Security

Version: 1.0
Last updated: 2026-12-04

This is deployment guidance based on repository configuration; it is not a
security certification or penetration test.

## Administrator authentication

- Cloud sessions use HS256 JWTs signed with `JWT_SECRET`, which must contain at
  least 32 UTF-8 bytes.
- The `cloud_session` cookie is HttpOnly, SameSite=Strict, host-only, and has a
  12-hour maximum age. `Secure` is added only when `NODE_ENV=production`.
- Cloud FE requests use `credentials: include`. The FE and API production
  hostnames are sibling HTTPS origins under `planetsinemaid.com`, so they are
  same-site for `SameSite=Strict`; credentialed CORS must still allow only the
  exact FE origin.
- Middleware checks the administrator account is active and validates the
  current auth/session epochs on protected API requests.
- Admin routes additionally check the required administrator permission.
- Public registration is disabled (`POST /api/auth/register` returns HTTP 410).
- Employee accounts are created active with an administrator-provided initial
  password. Cloud stores an Argon2id verifier and sends it only inside the
  signed authorization snapshot to the Local installation.
- An administrator-issued password-reset credential is one-time; its lifetime
  defaults to 60 minutes and is restricted to 5–1440 minutes. Deliver it only
  through a separately approved secure channel. No email-delivery service is
  configured by this repository.

## Signing keys and Local-to-Cloud authentication

`CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64` is a private RSA key; source validation
requires RSA-2048 or stronger. It signs Cloud authorization/configuration
artifacts for Local. Keep the private key only on Cloud. Configure the
corresponding public key on Local through
`CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64`; never put the private key in Cloud FE
variables or distribute it to cashier computers.

Local generates an RSA-2048 device key pair and stores its private key encrypted
using a key derived from `LOCAL_JWT_SECRET`. Cloud accepts normal
Local-to-Cloud requests only when signed by the active enrolled device key.
Re-enrolling a device revokes the previous device key.

Automatic provisioning is optional and uses `LOCAL_DEVICE_PROVISIONING_SECRET`
as a bootstrap credential shared by the protected Cloud BE and Local BE
environments. It must contain at least 32 bytes and must never be placed in
Cloud FE variables, source control, or logs. It is used only to register or
replace a Local device key; normal requests continue to use that device's
short-lived signed assertions. Anyone who obtains the bootstrap secret can
replace the active Local device, so restrict access to both server environments
and rotate the secret if exposed. Without it, use the existing short-lived,
single-use enrollment-code flow. Changing `LOCAL_JWT_SECRET` makes the stored
device private key undecryptable and requires provisioning again.

`CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64` remains required on Local to verify
Cloud-signed authorization snapshots and activation grants.

`JWT_SECRET`, the Cloud RSA key, Local signing secrets, database credentials,
Cloudflare account certificates, and tunnel credential files must be unique,
access-controlled, rotated through an approved process, and absent from Git,
issue reports, terminal output, and client-side `NEXT_PUBLIC_*` variables.

## Network, CORS, and cookies

- Set `SERVER_HOST=127.0.0.1` behind `cloudflared`; Cloud BE now defaults to
  loopback.
- For staging, set `CLOUD_FE_ORIGIN=https://alvaro.planetsinemaid.com`. For
  production, use the separately approved production FE origin. CORS permits
  credentialed requests from this single configured origin; never use `*`.
- The staging Cloud FE API origin is
  `https://alvaro-api.planetsinemaid.com`; FE API clients add `/api`. Obtain
  and configure a separate production API origin before production builds.
- Set `NODE_ENV=production` so session cookies receive `Secure`.
- Keep the cookie host-only; do not broaden it with a `Domain` attribute.
- Keep PostgreSQL private. Do not expose Cloud FE/BE origin ports publicly;
  Cloudflare Tunnel is outbound from the server.
- Protect SSH and allow only the approved Cloudflare Tunnel egress and
  operational package traffic.

## Development and production boundaries

Never reuse the Development database, signing secrets, or bootstrap values.
`cloud-be/.env.example` is a staging-shaped, production-mode example with
empty secret fields; it is not a production configuration.
`ecosystem.config.js` sets `NODE_ENV=development` and references
`api_relay_cloud_test`; it must not be used on a public server. The
[`ecosystem.staging.example.config.js`](../../ecosystem.staging.example.config.js)
is staging-only and must not be used for production. No production PM2
configuration is supplied.

The existing Cloud bootstrap scripts remain restricted to the local
Development DB or an isolated test schema. A separate one-time bootstrap
command is available only for the explicitly confirmed staging database
`api_relay_cloud`; it requires `NODE_ENV=production`, `CLOUD_ENVIRONMENT=staging`,
and a matching confirmation marker. It is not a production-admin workflow.
Never put its password or confirmation marker in PM2 configuration or tracked
files, and never run bootstrap as part of application startup.

## Known source/configuration observations

- No application-level rate limiter or Helmet middleware was found in the
  Cloud BE source. This document does not imply these controls exist. Review
  edge rate limiting, login-abuse monitoring, and security headers before
  public exposure.
- Cloud FE Next config allows remote images only from a hardcoded
  legacy-branded host under `/images/**`, retained temporarily to avoid
  breaking product images. Replace it only after the new host is approved.
- Target-server availability of the preferred ports 3030/4040 is unverified.
- No Cloud health endpoint is implemented.
- `cloud-fe/src/config/firebase.ts` references Firebase public config, but the
  module is not imported by the current Cloud FE source audit. Cloud sign-in
  uses the Cloud BE cookie API, not Firebase sign-in.
- No Cloudflare Access policy or tunnel is configured in the repository.

## Pre-public-exposure checklist

- [ ] Production admin provisioning workflow is approved and tested; the
  staging-only bootstrap command must not be used against production.
- [ ] Production secrets are unique, injected securely, and not logged.
- [ ] Cloud FE build contains only the approved public API URL.
- [ ] Cookie Secure, CORS origin, and same-site hostnames are verified in a
  real browser over HTTPS at the separately approved production hostnames.
- [ ] PostgreSQL accepts traffic only from approved private hosts.
- [ ] Tunnel credentials are protected and the origin ports are not public.
- [ ] Login/API rate limiting and monitoring have an approved design.
- [ ] Restore and rollback procedures have been rehearsed.
