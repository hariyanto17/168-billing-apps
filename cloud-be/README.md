# Cloud Backend

Cloud handles central administration, authorization, configuration releases,
transaction ingestion, and reporting. Cashier hardware integrations remain
Local-only.

## PostgreSQL migrations

Migrasi schema Cloud berada di `src/db/migrations/` dan dijalankan otomatis oleh backend saat startup, setelah tabel dasar `app_users` dibuat. Setiap migrasi berjalan dalam transaksi PostgreSQL dan checksum migrasi yang sudah diterapkan disimpan di `cloud_schema_migrations`.

Tambahkan perubahan schema sebagai file migrasi baru dengan pola `NNN_nama_migrasi.sql`. Jangan mengubah file migrasi yang checksum-nya sudah tercatat; buat migrasi baru sebagai gantinya. `npm run build` menyalin file migrasi ke direktori build agar tersedia saat backend dijalankan.

Migrasi identitas Cloud bersifat additive dan dijalankan oleh runner yang sama
pada startup. `003_cloud_session_revocation.sql` menambahkan epoch sesi Cloud;
verifikasi berjalan pada database development runtime dan database tes Cloud.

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
