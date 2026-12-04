# Cloud Deployment Guide

Version: 1.0
Last updated: 2026-12-04

This documentation describes the Cloud Backend (`cloud-be`), Cloud Frontend
(`cloud-fe`), PostgreSQL, Prisma ORM 7, PM2, and Cloudflare Tunnel using the
repository as inspected on the date above. It is an operations guide, not
evidence that a server has been deployed. No production resources were accessed.

## Status and deployment gates

The repository contains a development PM2 ecosystem file and a production
configuration example, but no verified production server state, Cloudflare
Tunnel configuration, or production database identity. Do not start a public
deployment until the open items in
[DEPLOYMENT_CHECKLIST.md](./DEPLOYMENT_CHECKLIST.md) are resolved.

Important current constraints:

- [`ecosystem.config.js`](../../ecosystem.config.js) starts development
  processes and points at the Development databases. It is **not** a production
  configuration.
- The Cloud administrator bootstrap scripts only permit the local Development
  database. There is no supported production first-administrator provisioning
  workflow in the current source.
- The Cloud BE package lockfile is ignored and not tracked. A clean checkout
  does not have a reproducible npm dependency lock.
- Staging public URLs are
  `https://alvaro.planetsinemaid.com` (Cloud FE) and
  `https://alvaro-api.planetsinemaid.com` (Cloud BE). The FE appends `/api` to
  its configured public API origin.
- Preferred internal Cloud FE/BE ports are `3030` and `4040`, respectively.
  Their availability on the target Ubuntu server has not been checked.
  Confirm ports before deployment and align PM2, Tunnel origins, and health
  checks if alternatives are required.
- `cloud-fe/.env.example` currently selects the staging public API origin.
  For local development, use the Cloud BE origin at port `4040`. Staging
  hostnames are not production endpoints; confirm the target origin before
  each build.
- There is no Cloud API health endpoint. See
  [OPERATIONS.md](./OPERATIONS.md) for safe checks.
- Ubuntu, PostgreSQL, PM2, and production resource versions/sizes are not
  certified by this repository. Recommendations are labeled as such.

## Reading order

1. [ARCHITECTURE.md](./ARCHITECTURE.md) — request and synchronization flows.
2. [SERVER_REQUIREMENTS.md](./SERVER_REQUIREMENTS.md) — verified facts and
   deployment recommendations.
3. [DATABASE.md](./DATABASE.md) — PostgreSQL and Prisma operations.
4. [ENVIRONMENT.md](./ENVIRONMENT.md) — environment-variable inventory.
5. [SECURITY.md](./SECURITY.md) — security boundaries and go-live checks.
6. [BUILD_AND_DEPLOY.md](./BUILD_AND_DEPLOY.md) — release sequence and rollback.
7. [PM2.md](./PM2.md) — actual development config and production gap.
8. [CLOUDFLARE.md](./CLOUDFLARE.md) — tunnel and hostname routing.
9. [OPERATIONS.md](./OPERATIONS.md) — routine checks and maintenance.
10. [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) — common failure paths.
11. [DEPLOYMENT_CHECKLIST.md](./DEPLOYMENT_CHECKLIST.md) — gated deployment
    procedure and acceptance criteria.

Repository references include
[`cloud-be/package.json`](../../cloud-be/package.json),
[`cloud-fe/package.json`](../../cloud-fe/package.json),
[`cloud-be/src/app.ts`](../../cloud-be/src/app.ts),
[`cloud-be/prisma/schema.prisma`](../../cloud-be/prisma/schema.prisma), and
[`cloud-fe/next.config.js`](../../cloud-fe/next.config.js).

## INSTRUCTIONS FOR AI CODERS WORKING ON THE SERVER

Before any server work:

1. Read all deployment documentation relevant to the planned change.
2. Inspect the current server state before making changes.
3. Never assume the server is empty or freshly installed.
4. Never overwrite existing PM2 configurations without auditing them.
5. Never overwrite Cloudflare Tunnel configurations without backing them up.
6. Never overwrite `.env` files.
7. Never expose secrets in reports or terminal output.
8. Never run destructive database commands.
9. Never run Prisma migrations without checking the target database.
10. Never run development seeders automatically.
11. Never modify Local hardware code as part of Cloud deployment.
12. Never change billing calculations as part of deployment.
13. Always verify services after deployment.
14. Report every command executed and its result.
15. Clearly distinguish successful operations from unverified assumptions.

These are mandatory safeguards. If actual server state conflicts with this
guide, stop, preserve the current configuration, and report the discrepancy
before proceeding.
