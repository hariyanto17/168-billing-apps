# Cloud Operations

Version: 1.0
Last updated: 2026-12-04

The public hostnames in this guide are staging-only. Production hostnames and
production process configuration have not been provided.

Only run these operations after identifying the server's PM2 account, process
names, environment files, database target, and tunnel configuration. The
repository does not describe the actual production host.

## Process status and logs

```bash
pm2 status
pm2 describe cloud-be
pm2 describe cloud-fe
pm2 logs cloud-be --lines 200
pm2 logs cloud-fe --lines 200
pm2 monit
```

Use the process names found in the live PM2 process list; do not assume they
match the repository config. PM2 logs normally live under the service user's
`~/.pm2/logs/`. The Cloud BE also writes selected warnings through Winston to
`cloud-be/logs/`.

## Start, stop, and restart

Start/stop/restart only the audited Cloud processes using the server's
production PM2 configuration. Example commands after confirming those names:

```bash
pm2 restart cloud-be
pm2 restart cloud-fe
pm2 stop cloud-be
pm2 stop cloud-fe
```

Do not run `pm2 restart all`, `pm2 delete all`, or `pm2 flush` on a shared host
without explicit impact review.

## API and database checks

There is no unauthenticated `/health` endpoint. The following unauthenticated
request is expected to return HTTP 401 when the Cloud BE route is reachable; it
is a routing check, not a full database-health check:

```bash
curl --silent --show-error --output /dev/null \
  --write-out 'HTTP %{http_code}\n' \
  https://alvaro-api.planetsinemaid.com/api/auth/me
```

For an internal origin check, use the verified Cloud BE port exported for the
production PM2 template:

```bash
BE_PORT="${ALVARO_CLOUD_BE_PORT:?set the verified Cloud BE port}"
curl --silent --show-error --output /dev/null \
  --write-out 'HTTP %{http_code}\n' \
  "http://127.0.0.1:${BE_PORT}/api/auth/me"
```

The public and internal requests should both reach the same API and return
HTTP 401 without a session cookie. Check the Cloud FE separately at
the verified internal port:

```bash
FE_PORT="${ALVARO_CLOUD_FE_PORT:?set the verified Cloud FE port}"
curl --silent --show-error --output /dev/null \
  --write-out 'HTTP %{http_code}\n' \
  "http://127.0.0.1:${FE_PORT}/auth/signin"
```

There is no dedicated health endpoint.

Use PM2 startup logs to confirm `validateAuthConfig()` and Prisma connection
completed. Check PostgreSQL reachability separately with the approved private
connection tooling, for example:

```bash
pg_isready --host="$PGHOST" --port="$PGPORT" --dbname="$PGDATABASE"
```

Do not print password variables. Check Prisma migration state from
`cloud-be/`:

```bash
npx prisma migrate status
```

## User and transaction operations

- Admin sign-in: `https://alvaro.planetsinemaid.com/auth/signin`.
- User management UI: `https://alvaro.planetsinemaid.com/admin/users`.
- Sales reports use the Cloud admin dashboard and
  `GET /api/reports/sales?from=<ISO>&to=<ISO>[&branchId=<uuid>]`.
- Local synchronization sends authorized events to the Cloud API; Cloud has no
  dedicated public sync-status/health endpoint. Review Cloud BE logs and
  authorized report results, and inspect Local's own sync/outbox status on the
  cashier computer.
- Cloud user/device mutations require an authenticated admin and appropriate
  permissions. Public signup is disabled.

Do not update application tables manually with SQL. Use application APIs or
Prisma migrations for approved changes.

## Updates and backups

Follow [BUILD_AND_DEPLOY.md](./BUILD_AND_DEPLOY.md) for release, backup,
migration, restart, verification, and rollback ordering. Take an off-host backup
before schema changes and periodically according to the approved retention
policy. This repository does not configure automated backup schedules.

After a server reboot, verify the PM2 systemd unit under the intended user and
verify Cloudflare Tunnel service status independently. Do not assume one
service's `active` state proves the other is healthy.
