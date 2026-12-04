# Cloud Deployment Checklist

Version: 1.0
Last updated: 2026-12-04

This checklist is a gated procedure for a future approved server deployment.
No server deployment was performed while writing it.

## Gate 0 — Confirm the target

- [ ] Obtain written approval for the server, environment, database, domain,
  and deployment window.
- [ ] Inspect existing processes, PM2 state, systemd services, tunnel
  configuration, ports, Git working tree, and backup status.
- [ ] On the target Ubuntu server, inspect whether ports `3030` and `4040` are
  listening. If occupied, do not stop the owner; select confirmed-free
  alternatives and record the selected Cloud FE/BE ports.
- [ ] Confirm OS release, CPU architecture, Node/npm/Yarn/PM2/PostgreSQL/
  `cloudflared` versions and available resources.
- [ ] Confirm no command or environment will target `api_relay_cloud_test`,
  Local Development databases, or any production system not explicitly
  approved.
- [ ] Record the release commit/artifact and rollback target.
- [ ] Stop if a pre-existing PM2, Cloudflare, database, or secret configuration
  would be overwritten.

## Gate 1 — Resolve repository deployment blockers

- [ ] Approve/pin Node.js and package-manager versions.
- [ ] Resolve the missing tracked Cloud BE lockfile before claiming
  reproducible production dependency installation.
- [ ] Create and review a production-only PM2 configuration after verifying
  ports. Do not use the development
  [`ecosystem.config.js`](../../ecosystem.config.js) or the staging-only
  [`ecosystem.staging.example.config.js`](../../ecosystem.staging.example.config.js).
- [ ] Obtain approved production FE/API hostnames and the production DNS zone.
  The `alvaro.planetsinemaid.com` and `alvaro-api.planetsinemaid.com` hosts are
  staging-only and must not be used for production.
- [ ] Approve a replacement for the temporarily retained legacy-branded image
  host before changing the Cloud FE allowlist.
- [ ] Design and approve a production-safe first-administrator provisioning
  process. Current bootstrap scripts are Development/test-only and must not be
  run in production.
- [ ] Confirm PostgreSQL version/provider, private network, dedicated role,
  backup, restore, and retention plan.
- [ ] Confirm rate-limit/security-header plan and external monitoring; neither
  is configured in current Cloud BE source.

## Gate 2 — Prepare infrastructure

- [ ] Provision the approved Ubuntu server and dedicated non-root application
  account.
- [ ] Install approved Node/npm and Yarn Classic versions.
- [ ] Install PostgreSQL only if approved to host it locally; otherwise verify
  private connectivity to the approved DB provider.
- [ ] Create a dedicated Cloud database and non-superuser role.
- [ ] Restrict PostgreSQL to local/private application access.
- [ ] Install `cloudflared` using official instructions; verify its version.
- [ ] Configure firewall: restrict SSH; allow required outbound tunnel traffic;
  do not expose PostgreSQL or Cloud FE/BE origin ports publicly.
- [ ] Back up any pre-existing server configuration before editing it.

## Gate 3 — Secrets and app configuration

- [ ] Inject production `JWT_SECRET` (at least 32 bytes) and Cloud RSA private
  signing key (2048-bit minimum) through a protected secret manager.
- [ ] Configure production `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and
  password without exposing values.
- [ ] Set `NODE_ENV=production`, `SERVER_HOST=127.0.0.1`, and the approved
  internal `SERVER_PORT`.
- [ ] Set `CLOUD_FE_ORIGIN` to the exact approved production FE origin.
- [ ] Set `NEXT_PUBLIC_API_URL` to the approved production API origin before
  the Cloud FE build; the FE adds `/api` to the origin.
- [ ] Configure Local BE's `CLOUD_API_URL` to the approved production API
  origin and its matching public signing key through its independent approved
  deployment process.
- [ ] Confirm no bootstrap variables or Development signing credentials are
  active in production.

## Gate 4 — Build and database migration

- [ ] Check out the approved immutable release.
- [ ] Install dependencies using the approved, locked package-manager process.
- [ ] Run Cloud BE `npm run prisma:validate`.
- [ ] Run Cloud BE `npm run prisma:generate`.
- [ ] Build Cloud BE and Cloud FE; confirm FE build has the public API URL.
- [ ] Verify `NODE_ENV`, `PGHOST`, `PGPORT`, `PGDATABASE`, and `PGUSER` identify
  only the approved production database.
- [ ] Create an encrypted backup and verify it with `pg_restore --list`.
- [ ] Run `npx prisma migrate status`, inspect pending migrations, and obtain
  approval.
- [ ] Run `npm run migrate:deploy`; then re-run `npx prisma migrate status`.
- [ ] Never run `migrate reset`, `db push`, or development seeders.

## Gate 5 — PM2 and Cloudflare

- [ ] Start only the reviewed production Cloud BE and Cloud FE PM2 processes.
- [ ] Verify both bind to loopback; verify Cloud BE startup connected to DB and
  passed auth-key validation.
- [ ] Add/verify routes on the existing Cloudflare Tunnel using the approved
  production FE/API hostnames and verified Cloud FE/BE loopback ports. Do not
  reuse the staging hostnames.
- [ ] Confirm the API route preserves `/api`.
- [ ] Confirm tunnel credentials are protected and the tunnel starts at boot
  without overwriting an existing service.
- [ ] Confirm no direct public origin port/database access.

## Gate 6 — Acceptance checks

- [ ] `pm2 status` shows intended Cloud processes online.
- [ ] Cloudflare reports the tunnel healthy.
- [ ] FE hostname serves HTTPS and sign-in page.
- [ ] An unauthenticated `GET` to the approved production API
  `/api/auth/me` returns the expected HTTP 401; no `/health` endpoint is
  expected.
- [ ] Browser login, cookie flags, CORS, logout, and protected `/admin/users`
  flow are verified with an approved test account.
- [ ] Cloud API sales report and a test Local transaction synchronization are
  verified with approved non-production test data.
- [ ] Cloud-to-Local signed user/configuration synchronization and
  acknowledgement are verified on an authorized Development Local node.
- [ ] Backup restore procedure and recovery contacts are confirmed.
- [ ] Report commands executed, results, release revision, migration status,
  unresolved issues, and any unverified assumptions.

## Completion status

This checklist is not complete. Target-server port availability, existing
Cloudflare Tunnel state, production database identity, reproducible Cloud BE
lockfile, and production-safe first-admin procedure remain unverified or
unresolved. Do not claim the application is deployed until all gates pass on
the approved server.
