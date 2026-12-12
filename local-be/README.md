# Backend Configuration Guide

## PostgreSQL Billing Persistence

The local backend applies versioned SQL migrations during startup. Build from
`local-be/` so the migration files are copied beside the compiled backend:

```bash
npm run build
npm start
```

On the first startup after this migration, the backend imports the existing
`data/relay-state.json` into PostgreSQL once and keeps the file unchanged.
Active relay sessions, completed transactions, and payments are then stored in
PostgreSQL. Pricing and billing-rule snapshots are recorded at session start.
Each explicit time extension records a separate pricing revision; the latest
revision continues to apply to the full elapsed session, matching the existing
extension calculation behavior. The business timezone defaults to
`Asia/Makassar` and can be set with `BUSINESS_TIMEZONE`.
The additive migration backfills existing sessions from their currently stored
snapshot; it does not reconstruct pricing revisions that were never persisted.
Existing transactions are left unchanged.

The Prisma upgrade migration `20261205210000_single_installation_upgrade`
converts the legacy one-branch Local database to a single installation. It
preserves local transaction and authorization data, maps the legacy branch UUID
to the installation ID, then removes organization/branch tables. It aborts
before migration if multiple organizations or branches are present. Back up
the database and check its Prisma migration history before running
`npm run migrate:deploy` from `local-be/`; this Prisma migration is separate
from the Local backend's runtime SQL migration runner.

## Product sales and stock synchronization

The Prisma migration `20261205223000_product_catalog_inventory_sales` adds a
Local cache for the Cloud product catalog and stock movements, plus separate
product sales, sale items, payments, and a product-sync cursor. Employees can
sell products while Cloud is unavailable; Local checks and decrements cached
stock in the same transaction that records the sale and its outbox event.
Pending events are synchronized when Cloud becomes available. Cloud manages
product prices and inventory adjustments, with price history recording the
admin account and stock movements retained for audit.

Cloud stock adjustments made while Local is offline can conflict with unsynced
Local sales. Review movement history after reconnecting; stock reconciliation
may require an explicit adjustment.

## Preventing system sleep during active sessions

The Local backend prevents idle system sleep while any relay is active or its
billing session is still being finalized. The display may still turn off. This
uses `caffeinate` on macOS and the Windows `SetThreadExecutionState` API on
Windows; the assertion is released when all sessions end or the backend exits.
Linux is not supported. Explicit sleep, hibernation, or closing a laptop lid may
still suspend the computer, so keep the cashier computer open and powered
during operation.

## Arduino relay controller

The Local backend controls the Arduino Nano over USB Serial at 115200 baud.
Set `DEFAULT_PORT=auto` to discover the Arduino on Windows, macOS, or Linux;
the backend scans USB serial ports and accepts only a device that completes
the Arduino `PING`/`PONG` handshake. Set `DEFAULT_PORT` to a specific COM port
or device path only when automatic discovery is unsuitable. Automatic mode
re-scans after disconnects, so the Arduino can be moved to another USB socket
without changing its COM/device path in configuration. The backend opens one persistent connection, waits
for the board's startup interval, and requires a successful `PING`/`PONG`
before sending relay commands. Commands are serialized and considered
successful only after the matching Arduino acknowledgement is received.

Only Arduino channels 1 through 15 are supported. The Local backend caps
`RELAY_COUNT` at 15; if a higher value is configured, it logs a warning and
exposes only the supported channels. Channel 16 and D13 are not relay outputs.
`STATUS` reports the last commanded in-memory state, not sensed relay-contact
feedback. A timeout or disconnect invalidates the serial connection; the
backend reconnects with bounded backoff and repeats the PING handshake before
accepting more commands.

In development, set `DISABLE_HARDWARE=true` to mock relay commands without
opening the serial port. For initial hardware commissioning, verify relay
indicators only; do not connect mains voltage or other electrical loads.

## Development authentication

Local development settings and secrets belong in the ignored `local-be/.env`
file. The backend requires a Local session secret, the Cloud RSA public key,
`LOCAL_CLOUD_SHARED_SECRET`, and `CLOUD_API_URL`; it refuses to start when
these settings are missing or invalid. Local-to-Cloud requests use only the
shared secret; Cloud-signed authorization/configuration artifacts are still
verified locally. Never copy generated values into `.env.example`.

The Local development frontend uses `http://127.0.0.1:3000` (matching the
Local API host for its strict session cookie); Cloud development uses
`http://localhost:3030`; Local and Cloud APIs use ports 4000 and 4040. Local
HTTP development still uses HttpOnly and SameSite cookies. Production
deployment will require HTTPS and secure cookies.
Socket.IO accepts only the exact configured `LOCAL_FE_ORIGIN`; missing or
different Origin headers are rejected. Logging out increments the account's
Local session epoch, invalidating all its active Local sessions while preserving
the Cloud authorization epoch.

Migration `005_local_session_revocation.sql` adds the Local session epoch. It is
applied by the Local migration runner at startup and does not change existing
password verifiers or Cloud authorization grants.

## Database tests

The persistence integration test is skipped unless `PGDATABASE` explicitly
names an isolated database matching `api_relay_*_test`. Use
`api_relay_local_auth_test` for Local tests. Never run database tests against
`api_relay_auth` or another operational development database.

```bash
PGDATABASE=api_relay_local_auth_test npm test
```

## 1. Setup Port USB Persisten (Ubuntu/Linux)

Agar port USB mikrokontroler tidak berubah-ubah (misalnya dari `ttyUSB0` ke `ttyUSB1`) setelah restart, kita perlu membuat aturan **udev** untuk memberikan nama tetap (alias), misalnya `/dev/ttyRelay`.

### Langkah-langkah:

1.  **Identifikasi Device**
    Pastikan alat tercolok. Cek ID Vendor dan Product:
    ```bash
    udevadm info -a -n /dev/ttyUSB0 | grep -E "idVendor|idProduct"
    ```
    *Untuk chip CH340 (umum dipakai), biasanya:*
    *   `idVendor`: `1a86`
    *   `idProduct`: `7523`

2.  **Buat File Rules**
    Buka terminal dan buat file konfigurasi baru:
    ```bash
    sudo nano /etc/udev/rules.d/99-usb-serial.rules
    ```

3.  **Isi Konfigurasi**
    Salin dan tempel baris berikut ke dalam file tersebut (pastikan satu baris):
    ```text
    SUBSYSTEM=="tty", ATTRS{idVendor}=="1a86", ATTRS{idProduct}=="7523", SYMLINK+="ttyRelay", MODE="0666"
    ```
    *(Tekan `Ctrl+O` lalu `Enter` untuk save, `Ctrl+X` untuk exit)*

4.  **Terapkan Perubahan**
    Reload aturan tanpa restart komputer:
    ```bash
    sudo udevadm control --reload-rules && sudo udevadm trigger
    ```

5.  **Verifikasi**
    Cek apakah alias berhasil dibuat:
    ```bash
    ls -l /dev/ttyRelay
    ```
    *Output harus menunjukkan panah ke port asli, misal: `/dev/ttyRelay -> ttyUSB0`*

---

## 2. Setup Firebase Service Account

File `serviceAccountKey.json` diperlukan agar backend memiliki akses admin penuh ke Firebase (Firestore, Auth, dll).

### Cara Download:

1.  Buka Firebase Console.
2.  Pilih project Anda.
3.  Klik icon **Gear (Roda Gigi)** di menu kiri atas (sebelah "Project Overview") > pilih **Project settings**.
4.  Pilih tab **Service accounts**.
5.  Di bagian bawah, klik tombol biru **Generate new private key**.
6.  Konfirmasi dengan klik **Generate key**.
7.  File `.json` akan terdownload. **Rename** file tersebut menjadi `serviceAccountKey.json`.
8.  Pindahkan file tersebut ke root folder `backend/` (sejajar dengan `package.json`).

> **PENTING:** Jangan pernah meng-upload file `serviceAccountKey.json` ke GitHub/GitLab publik karena berisi kunci rahasia akses database Anda.