# Local Billing Apps

Aplikasi billing billiard dengan Local FE/BE dan Cloud FE/BE.

## 🏗️ Arsitektur

```
Local development FE :5173 ── Local BE :4000 ── Local PostgreSQL
                                  │
                                  └── async synchronization
Cloud admin FE    :3030 ── Cloud BE :4040 ── Cloud PostgreSQL
```

The Local production build serves both frontend and backend on port `4000`.
Local PostgreSQL is the cashier transaction source of truth and supports offline operation. Cloud PostgreSQL stores central administration, synchronized transactions, and reporting data. Cloud does not control Local hardware.

## Single-installation architecture

- One Cloud installation manages one Local cashier installation.
- Cloud is restricted to administrators.
- Local employees authenticate on the Local installation and remain usable
  with a 24-hour authorization lease while the network is unavailable.
- Branches, organizations, branch selectors, and sync-node branches are not
  application concepts.
- Local-to-Cloud requests use a one-time device enrollment and short-lived
  signatures from the enrolled RSA key. Cloud-signed configuration/authorization,
  transaction outbox idempotency, and offline authorization protections remain
  required.

## 🚀 Quick Start

Untuk langkah setup komputer baru secara lengkap, termasuk PostgreSQL, key
development, migrasi, bootstrap admin, dan menjalankan Local/Cloud, ikuti
[Panduan Local Development](docs/LOCAL_DEVELOPMENT.md).

### 1. Install Dependencies (First Time)

```bash
npm --prefix local install
npm --prefix cloud-be install
npm --prefix cloud-fe install
```

### 2. Configure Environment Variables

Copy backend examples to ignored `.env` files and frontend examples to ignored
`.env.local` files, then configure:

- `local/.env`: Local database, Local session secret, Cloud API URL, and the
  matching Cloud public key. The Cloud admin issues a one-time enrollment code
  for each Local installation; no shared Local–Cloud secret is configured.
- `cloud-be/.env`: separate Cloud Development database, Cloud signing
  secret/key, and bootstrap settings. Its example is staging-shaped; change the
  database and environment to the local Development values in the full guide.
- `cloud-fe/.env.local`: point to Cloud API port 4040. The integrated Local
  frontend uses the same-origin API proxy.

Keep all environment files ignored by Git and restricted to mode `600`. Do not
reuse Local and Cloud signing secrets, expose secret values, reset existing
credentials, or seed duplicate administrator accounts.

### 3. Run All Services

```bash
# Local development (Vite FE + Local BE)
npm --prefix local run dev

# Cloud services, in separate terminals
npm --prefix cloud-be run dev
npm --prefix cloud-fe run dev
```

## 📦 Project Structure

```
local-billing-apps/
├── local/                 # Integrated Local Vite frontend + Node backend
│   ├── client/            # React frontend and PWA
│   ├── src/               # Local API, auth, billing, and sync
│   └── package.json
│
├── local-be/               # Legacy split Local backend
│   ├── src/                # Local auth, billing, persistence, and sync
│   └── package.json
│
├── local-fe/               # Legacy split Local frontend (Next.js)
│   ├── src/
│   │   ├── app/            # Next.js app router
│   │   ├── components/     # React components
│   │   ├── lib/            # Redux, APIs
│   │   └── hooks/          # Custom hooks
│   └── package.json
│
├── cloud-fe/               # Central administration frontend (Next.js)
│   └── package.json
├── cloud-be/               # Central administration and synchronization API
│   └── package.json
│
└── package.json            # Root package.json (this file)
```

Local hardware integrations remain Local-only. Cloud handles administration, authorization/configuration releases, transaction ingestion, and reporting.

## Admin features and UI

For table configuration persistence, finance categorization, branch defaults,
admin navigation, UI theme, and the reusable date-time picker, see
[Admin features and UI](docs/admin-features.md).

## 🛠️ Development Mode

Set `DISABLE_HARDWARE=true` in `local/.env` to run Local development without
initializing Arduino hardware. Set it to `false` when testing relay control with
the Arduino connected.

## 📋 Available Scripts

### Root Directory

```bash
npm --prefix local run dev       # Local Vite frontend + backend
npm --prefix local run build     # Build Local for single-port production
npm --prefix cloud-be run dev    # Cloud backend
npm --prefix cloud-be run build  # Build Cloud backend
npm --prefix cloud-fe run dev    # Cloud frontend
npm --prefix cloud-fe run build  # Build Cloud frontend
```

## 🔐 Default Ports

- **Frontend employee (development)**: http://127.0.0.1:5173
- **Local production app**: http://127.0.0.1:4000
- **Cloud frontend**: http://localhost:3030
- **Local backend API**: http://127.0.0.1:4000
- **Cloud backend API**: http://localhost:4040

## 📡 Backend Events

### Local backend (Port 4000)

- Socket.io Events:
  - `control_relay` - Control local VIP-2 relay
  - `request_initial_state` - Request relay states
  - `transfer_table` - Transfer relay operation between initialized VIP-2 tables
  - `resolve_payment` - Resolve pending payment

## 🔄 Data Flow

### Relay Control VIP-2

```
Frontend → Socket (VIP-2) → Local Hardware (Arduino)
                ↓
         Track in relay-state.json
                ↓
         Broadcast to Frontend
```

Local transactions are committed locally before synchronization. A Cloud outage does not block ordinary cashier operations while the Local authorization lease is valid.

## 🐛 Troubleshooting

### Port Already in Use

```bash
# Inspect listeners before stopping a development process
lsof -nP -iTCP:4000 -sTCP:LISTEN
lsof -nP -iTCP:4040 -sTCP:LISTEN
lsof -nP -iTCP:5173 -sTCP:LISTEN
lsof -nP -iTCP:3030 -sTCP:LISTEN
```

### Socket.io Connection Failed

1. Pastikan local backend sudah berjalan
2. Pastikan Local backend port `4000` dapat diakses melalui dev proxy Vite
3. Check browser console untuk error details

## Automated verification

Run backend tests only against the isolated `api_relay_local_auth_test` and
`api_relay_cloud_auth_test` databases. The cross-backend configuration test is
enabled with `RUN_CONFIGURATION_E2E_TESTS=1`; it uses temporary schemas in both
test databases and removes them after completion.

## 📄 License

MIT

## 👤 Author

Hari
