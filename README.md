# Local Billing Apps

Aplikasi billing lokal. Integrasi API ke VIP-1 dan PS sudah dihapus; fitur frontend yang memerlukan API tersebut tidak tersedia.

## 🏗️ Arsitektur

```
Local employee FE :3000 ── Local BE :4000 ── Local PostgreSQL
                                  │
                                  └── async synchronization
Cloud admin FE    :3030 ── Cloud BE :4040 ── Cloud PostgreSQL
```

Local PostgreSQL is the cashier transaction source of truth and supports offline operation. Cloud PostgreSQL stores central administration, synchronized transactions, and reporting data. Cloud does not control Local hardware.

## Single-installation architecture

- One Cloud installation manages one Local cashier installation.
- Cloud is restricted to administrators.
- Local employees authenticate on the Local installation and remain usable
  with a 24-hour authorization lease while the network is unavailable.
- Branches, organizations, branch selectors, and sync-node branches are not
  application concepts.
- Local-to-Cloud requests use only the shared `LOCAL_CLOUD_SHARED_SECRET`.
  Cloud-signed configuration/authorization, transaction outbox idempotency, and
  offline authorization protections remain required; device IDs are metadata
  only and are not used to authenticate requests.

## 🚀 Quick Start

Untuk langkah setup komputer baru secara lengkap, termasuk PostgreSQL, key
development, migrasi, bootstrap admin, dan menjalankan Local/Cloud, ikuti
[Panduan Local Development](docs/LOCAL_DEVELOPMENT.md).

### 1. Install Dependencies (First Time)

```bash
npm run install:all
```

### 2. Configure Environment Variables

Copy backend examples to ignored `.env` files and frontend examples to ignored
`.env.local` files, then configure:

- `local-be/.env`: Local Development database, Local session secret, Cloud API
  URL, matching Cloud public key, and the same `LOCAL_CLOUD_SHARED_SECRET` as
  Cloud.
- `cloud-be/.env`: separate Cloud Development database, Cloud signing
  secret/key, and bootstrap settings. Its example is staging-shaped; change the
  database and environment to the local Development values in the full guide.
- `local-fe/.env.local` and `cloud-fe/.env.local`: point to Local API port 4000
  and Cloud API port 4040, respectively.

Keep all environment files ignored by Git and restricted to mode `600`. Do not
reuse Local and Cloud signing secrets, expose secret values, reset existing
credentials, or seed duplicate administrator accounts.

### 3. Run All Services

```bash
# Run all four development applications
npm run dev

# Or run individual applications
npm run dev:local-be
npm run dev:local-fe
npm run dev:cloud-be
npm run dev:frontend  # Cloud FE
```

## 📦 Project Structure

```
local-billing-apps/
├── local-be/               # Local backend (Socket.io + PostgreSQL auth)
│   ├── src/                # Local auth, billing, persistence, and sync
│   └── package.json
│
├── local-fe/               # Frontend employee (Next.js)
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

Development mode skips Local hardware initialization and relay commands. Hardware behavior is intentionally not covered by this setup guide.

## 📋 Available Scripts

### Root Directory

```bash
npm run dev              # Run all services concurrently
npm run dev:local-be     # Run local backend only
npm run dev:local-fe     # Run employee frontend only
npm run dev:cloud-be     # Run Cloud backend only
npm run dev:frontend     # Run Cloud frontend only
npm run install:all      # Install dependencies for all services
npm run build:all        # Build all four applications
```

## 🔐 Default Ports

- **Frontend employee**: http://localhost:3000
- **Cloud frontend**: http://localhost:3030
- **Local backend API**: http://localhost:4000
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
Frontend → Socket (VIP-2) → Local Hardware (STM32)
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
lsof -nP -iTCP:3000 -sTCP:LISTEN
lsof -nP -iTCP:3030 -sTCP:LISTEN
```

### Socket.io Connection Failed

1. Pastikan local backend sudah berjalan
2. Check NEXT_PUBLIC_SOCKET_VIP2_URL di `local-fe/.env.local`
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
