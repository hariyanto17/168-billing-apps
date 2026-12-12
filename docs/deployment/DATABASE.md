# Cloud Database and Prisma

Version: 1.0
Last updated: 2026-12-05

## Source of truth

Prisma Migrate is the schema/migration system for Cloud. Do not use `db push`,
`migrate reset`, manual DDL, or an alternate SQL migration runner on a deployed
database.

- Schema: [`cloud-be/prisma/schema.prisma`](../../cloud-be/prisma/schema.prisma)
- Migrations: [`cloud-be/prisma/migrations/`](../../cloud-be/prisma/migrations/)
- Prisma config: [`cloud-be/prisma.config.ts`](../../cloud-be/prisma.config.ts)
- Prisma client initialization:
  [`cloud-be/src/db/prisma.ts`](../../cloud-be/src/db/prisma.ts)
- Generated client: `cloud-be/src/generated/prisma/` (generated, not source of
  truth)

The generator is `prisma-client`; the backend uses Prisma 7 with
`@prisma/adapter-pg`. It does not use a `DATABASE_URL` connection string.
Runtime and migration configuration use `PGHOST`, `PGPORT`, `PGDATABASE`,
`PGUSER`, and optionally `PGPASSWORD`/`PGOPTIONS`. The production schema is
`public`; `PGSCHEMA` is reserved for isolated tests.
The Cloud BE does not read a generic `PORT` variable; configure
`SERVER_PORT`.

The running application only calls Prisma `$connect()` during startup. It does
not apply migrations or seed data automatically. Deploy migrations explicitly
before restarting the backend.

## Development and production separation

`cloud-be/.env.example` is a non-secret staging-shaped example and uses
`NODE_ENV=production` with `PGDATABASE=api_relay_cloud`. Do not copy it as a
production configuration. Development migrations use a separate local
environment:

- Host: `127.0.0.1`
- Database: `api_relay_cloud_test`
- User: `api_relay_app`

Never use the staging example for production. Create a distinct production
database and non-superuser role with a server-specific name. Confirm the actual
hostname, database name, role, and environment before every migration or backup
command.

The Prisma config restricts Development migrations to
`api_relay_cloud_test` or its shadow database on `127.0.0.1`. It uses a shadow
database only when `NODE_ENV=development`; production deploys must use
`NODE_ENV=production` and `migrate deploy`.

The current BE configuration has one `PGUSER` for both runtime and migration
connections. It does not support separate runtime and migration credentials.
Grant that dedicated role only the access needed on the Cloud database/schema;
never use a PostgreSQL superuser for the application.

## Provision PostgreSQL

The repository does not pin a PostgreSQL server version or production database
name. Confirm both with the database owner before provisioning. The following
are examples using placeholders; review the target before running:

```bash
# Ubuntu example; only if PostgreSQL is approved to run on this host.
sudo apt update
sudo apt install postgresql postgresql-client

# Prompt for a role password rather than placing it in shell history.
read -r -p "Dedicated Cloud DB role: " CLOUD_ROLE
read -r -p "Cloud database name: " CLOUD_DATABASE
sudo -u postgres createuser --login --pwprompt "$CLOUD_ROLE"
sudo -u postgres createdb --owner="$CLOUD_ROLE" "$CLOUD_DATABASE"
```

The `PGUSER` role used by `migrate deploy` must be able to create/alter objects
in the target schema. Do not manually create application tables or indexes.
For managed PostgreSQL, follow the provider's private-network and TLS guidance;
the application has not been verified against a remote managed database.

## Validate and deploy migrations

Run from `cloud-be/` after loading the approved production environment. Check
the target identity first; never source the Development `.env` for production.

```bash
node --version
printf 'NODE_ENV=%s PGHOST=%s PGPORT=%s PGDATABASE=%s PGUSER=%s\n' \
  "$NODE_ENV" "$PGHOST" "$PGPORT" "$PGDATABASE" "$PGUSER"

npm run prisma:validate
npm run prisma:generate
npx prisma migrate status
npm run migrate:deploy
npx prisma migrate status
```

Expected: schema validation succeeds; migration status identifies the intended
Cloud database and reports it up to date after deployment. If the identity,
pending migration list, or environment is unexpected, stop.

The `20261205210000_single_installation_upgrade` migration converts the legacy
single-branch Cloud schema to one installation. It carries the branch UUID
forward as the installation ID and preserves users, configuration, device
enrollment, sync events, and transactions before removing organization/branch
tables. It aborts if multiple organizations or branches exist, or if sync
sequences, aggregate versions, or configuration acknowledgements would collide.
Take and verify a backup first; inspect the target's migration history and
schema before deploying. The migration skips legacy conversion only when the
expected single-installation tables already exist; an incomplete or unknown
schema aborts. For a staging database whose recorded initial migration differs
from the repository and whose live schema is already single-installation, use
the guarded staging reset below to rebuild migration history from the current
files. This deletes all staging data. Do not mark migrations applied or edit
`_prisma_migrations` manually. After a legacy upgrade, run the approved Cloud
bootstrap flow once so it publishes a new installation-scoped signature for
the preserved configuration before Local sync resumes.

The `20261205223000_product_catalog_inventory_sales` migrations add the Cloud
product catalog, price history, inventory movements, and synchronized sales;
the Local migration adds the cached catalog, offline sales, and inventory sync
cursor. Deploy the Cloud migration before relying on Local catalog sync. Back
up both databases and verify their migration histories before applying these
changes. Local offline sales and Cloud stock adjustments can overlap; reconcile
the recorded movement history after reconnecting.

The Cloud migration
`20261212204000_allow_product_sale_sync_event_type` updates the
`cloud_sync_events` check constraint to accept both `transaction.completed`
and `product_sale.completed`. Without it, a product-sale event violates the
database check and rolls back every event in the same ingestion batch.

The Cloud migration
`20261212211500_make_sync_sequence_non_unique` drops only the unique index on
`(installation_id, sequence)`. Event UUID remains the idempotency identity;
aggregate/version uniqueness remains enforced. Sequence is retained as ordering
metadata and may collide when a Local database's sequence is reset or restored.
Unique conflicts that cannot be identified as aggregate/version conflicts are
reported as generic `SYNC_CONFLICT`, not sequence conflicts.

`npm run migrate:dev` is for Development only. Never run
`prisma migrate reset` or `prisma db push` against a deployed database.

## Staging database reset

The public server database `api_relay_cloud` is staging test data. It can be
rebuilt only through the Cloud guard script:

```bash
cd cloud-be
NODE_ENV=production CLOUD_ENVIRONMENT=staging \
PGHOST=127.0.0.1 PGPORT=5432 PGDATABASE=api_relay_cloud \
npm run db:reset:staging
```

After reset, seed a staging administrator and singleton installation with:

```bash
NODE_ENV=production CLOUD_ENVIRONMENT=staging \
PGHOST=127.0.0.1 PGPORT=5432 PGDATABASE=api_relay_cloud \
npm run bootstrap:staging
```

Both commands reject other database targets. The reset replaces all staging
rows and migration state with the current Prisma schema. It does not operate on
the Local database or production databases.

## Backups and restore

Take and verify an encrypted, access-controlled backup before every migration.
Use approved credentials via `.pgpass`/secret manager rather than a password
argument. Example (after loading approved connection variables):

```bash
umask 077
export BACKUP_FILE="<secure-backup-directory>/cloud-$(date +%Y%m%d-%H%M%S).dump"
pg_dump --format=custom --no-owner --file="$BACKUP_FILE" "$PGDATABASE"
pg_restore --list "$BACKUP_FILE" >/dev/null
```

Restore into a separately named, empty recovery database first; never run a
`--clean` restore against the live database as a routine rollback:

```bash
read -r -p "New recovery database name: " RECOVERY_DATABASE
createdb --owner="$PGUSER" "$RECOVERY_DATABASE"
pg_restore --exit-on-error --no-owner \
  --dbname="$RECOVERY_DATABASE" "$BACKUP_FILE"
```

Validate the recovered database before any approved cutover. Backup scheduling,
encryption, off-host retention, and restore drills are not configured in this
repository and must be provided operationally.

## PostgreSQL-specific raw SQL

The Cloud BE otherwise uses Prisma Client for database access. Parameterized
raw SQL remains in narrowly scoped transactional operations:

- `FOR UPDATE` row locks in
  [`authService.ts`](../../cloud-be/src/services/authService.ts) and
  [`configurationService.ts`](../../cloud-be/src/services/configurationService.ts)
  protect concurrent authorization and configuration changes.
- `pg_advisory_xact_lock` in
  [`syncService.ts`](../../cloud-be/src/services/syncService.ts) serializes
  idempotent event/transaction ingestion.

Device enrollment tables and Local private-key columns are retained for
compatibility with existing development data, but Local-to-Cloud sync no longer
uses them. The single-installation migration removes legacy organization and
branch tables only after copying their single-branch data into installation
records.

These operations are parameterized and part of application transaction
semantics. Do not remove or replace them as a deployment task. See the source
files before making any separate approved database refactor.
