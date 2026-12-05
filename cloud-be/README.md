# Cloud Backend

Cloud handles central administration, authorization, configuration releases,
transaction ingestion, and reporting. Cashier hardware integrations remain
Local-only.

## PostgreSQL migrations

Cloud uses Prisma Migrate with the schema in `prisma/schema.prisma`. Migration
history is stored in `prisma/migrations/`. Apply migrations explicitly before
starting the backend; the backend and frontend do not create or alter database
tables.

For the singleton staging database `api_relay_cloud`, only the guarded reset
command is allowed:

```bash
NODE_ENV=production CLOUD_ENVIRONMENT=staging \
PGHOST=127.0.0.1 PGPORT=5432 PGDATABASE=api_relay_cloud \
npm run db:reset:staging
```

The reset command refuses every target other than the confirmed staging database
and uses `prisma migrate reset --force`. It deletes all staging data. Never run
it against production or a Development database.

## Development authentication

Simpan `JWT_SECRET` dan private key RSA development Cloud hanya di `cloud-be/.env`
yang diabaikan Git. Pasangkan public key yang sesuai di `local-be/.env`.
Gunakan secret Local yang berbeda dan jangan pernah menaruh nilai secret pada
`.env.example`. Startup Cloud gagal jika signing key atau secret sesi tidak ada
atau tidak valid.

Pengembangan lokal menggunakan Cloud API di port 4040 dan Cloud FE di port 3030.
HTTP hanya ditujukan untuk loopback development; autentikasi dan verifikasi
tanda tangan tetap aktif. Logout menaikkan epoch sesi administrator sehingga
seluruh sesi aktif untuk akun tersebut tidak lagi diterima; login berikutnya
membuat sesi baru.

Migration tests may only run against an isolated database whose name matches
`api_relay_*_test`; use `api_relay_cloud_auth_test`. Database
`api_relay_cloud_test` is the development runtime database, not a migration
test target.

## Cloud-to-Local configuration integration

The cross-backend integration test publishes a signed Cloud release, downloads
it through the Cloud sync API, applies it using Local signature verification,
and verifies the Cloud acknowledgment. It uses temporary schemas in both
`api_relay_cloud_auth_test` and `api_relay_local_auth_test`; it does not connect
to development runtime or production databases.

```bash
(cd ../local-be && npm run build)
npm run build
PGDATABASE=api_relay_cloud_auth_test RUN_CONFIGURATION_E2E_TESTS=1 \
  node --test test/configurationE2E.test.js
```
