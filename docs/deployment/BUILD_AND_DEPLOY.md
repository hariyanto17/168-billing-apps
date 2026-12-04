# Build and Deploy

Version: 1.0
Last updated: 2026-12-04

This is a release procedure template, not a record of a completed deployment.
Do not run it until the server, production database, domain, and secrets are
approved and the deployment gates in
[DEPLOYMENT_CHECKLIST.md](./DEPLOYMENT_CHECKLIST.md) are satisfied.

## 1. Audit and prepare a release

On the server, inspect current Git state, Node/Yarn versions, PM2 processes,
system services, Cloudflare Tunnel state, ports, database target, and backups.
Do not replace an existing configuration. Prepare an immutable release
directory or approved Git commit and record its revision.

The checked-in [`ecosystem.config.js`](../../ecosystem.config.js) is
development-only. Do not use it to start production.

## 2. Install dependencies

Cloud BE has no tracked lockfile: `cloud-be/package-lock.json` is ignored by
`.gitignore`. A clean checkout cannot use `npm ci` reproducibly. The root
`install:all` script uses `npm install`, but that does not make the Cloud BE
dependency graph reproducible. **Stop before public production until a reviewed
lockfile and install policy are approved.** Do not copy an ignored lockfile
from a developer machine.

Cloud FE has a tracked Yarn v1 lockfile. With Yarn Classic 1.x installed:

```bash
cd <release>/cloud-fe
yarn install --frozen-lockfile
```

Record and verify the Yarn version; it is not pinned by `package.json`.

## 3. Configure and build

Inject production environment values securely as described in
[ENVIRONMENT.md](./ENVIRONMENT.md). Do not use Development database names,
origins, signing keys, or bootstrap values. Set `NODE_ENV=production`,
`SERVER_HOST=127.0.0.1`, and ports verified free on the target Ubuntu server.
The preferred Cloud FE/BE ports are `3030`/`4040`, but their availability is
not known from this repository.

Build Cloud BE:

```bash
cd <release>/cloud-be
npm run prisma:validate
npm run prisma:generate
npm run build
```

The Cloud BE build emits `dist/cloud-be/src/app.js`, which is also the target of
the package `start` script.

Build Cloud FE with its public API URL set **before** the build:

```bash
cd <release>/cloud-fe
NEXT_PUBLIC_API_URL="https://<approved-production-api-origin>" yarn build
```

The Cloud FE adds `/api` to this origin. The value is included in client-side
output. Do not put credentials in the URL. Confirm the generated build uses
the approved production host before release. The `planetsinemaid.com` hostnames
documented in `CLOUDFLARE.md` are staging-only and must not be used here.

## 4. Back up, verify target, and migrate

Before migration, print only non-secret identity fields and confirm
`NODE_ENV=production`, `PGHOST`, `PGPORT`, `PGDATABASE`, and `PGUSER` match the
approved production target. Never print `PGPASSWORD` or signing secrets.

Create and verify a database backup using
[DATABASE.md](./DATABASE.md). Then, from `cloud-be/`:

```bash
npx prisma migrate status
npm run migrate:deploy
npx prisma migrate status
```

Do not run `migrate dev`, `migrate reset`, or `db push` against the deployed
database. If the target identity is unexpected or status is not understood,
stop without changing schema.

## 5. Start and verify Cloud services

There is no production PM2 template in this repository. The
[`ecosystem.staging.example.config.js`](../../ecosystem.staging.example.config.js)
is staging-only and must not be used for production. Create and review a
production-specific configuration after auditing the existing PM2 state and
verifying both selected ports; see [PM2.md](./PM2.md).

Expected package start scripts:

- Cloud BE: `npm start` (`node dist/cloud-be/src/app.js`)
- Cloud FE: `yarn start` (`next start -p 3030`; production PM2 template
  supplies its verified port and loopback hostname directly to Next.js)

Run behind a production PM2 configuration with both services bound to loopback.
Configure the existing production tunnel with separately approved production
hostnames and verified ports. [CLOUDFLARE.md](./CLOUDFLARE.md) documents
staging only. Verify PM2 status/logs, Cloudflare tunnel health, CORS, cookies,
and the protected API response as described in
[OPERATIONS.md](./OPERATIONS.md).

## 6. Staging administrator bootstrap

For a staging-only test database named `api_relay_cloud`, after migrations and
before accepting test logins, set the bootstrap identity values in the
protected, untracked Cloud BE environment. Keep
`CLOUD_BOOTSTRAP_ADMIN_PASSWORD` out of command arguments and tracked files.
From `cloud-be/`, run the one-time command:

```bash
CLOUD_ENVIRONMENT=staging \
CLOUD_STAGING_BOOTSTRAP_CONFIRM=api_relay_cloud \
CLOUD_STAGING_DATABASE_HOST_CONFIRM=127.0.0.1 \
NODE_ENV=production npm run bootstrap:staging
```

The script refuses other database names/environments, creates the administrator
only if absent, then initializes the organization/branch mapping. It does not
reset an existing password or remap conflicting data. Do not put the
confirmation marker in PM2. This flow is not supported for production
databases.

## 7. First production administrator

The `seed:accounts` and `bootstrap:organization` commands are Development/test
operations; only `bootstrap:staging` may invoke them in the explicitly
confirmed staging context. Do not bypass these guards, run a Development
seeder against production, or expose a bootstrap endpoint. A production-safe
first-admin provisioning procedure must be separately designed, reviewed, and
approved before production acceptance.

## 8. Rollback

1. If an application-only release fails, stop/restart to the previously
   recorded immutable application release and restore its approved environment
   snapshot without exposing secrets.
2. Re-run service and API checks.
3. Prisma migrations have no repository-defined automatic down-migration
   workflow. Prefer a reviewed forward fix. Restore a database backup only to a
   separate recovery target, validate it, and obtain explicit database-owner
   approval before any cutover.
4. Never use `migrate reset` as rollback.

No deployment or rollback was performed as part of this documentation task.
