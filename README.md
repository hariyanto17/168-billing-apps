# Local Billing Apps

Aplikasi billing lokal. Integrasi API ke VIP-1 dan PS sudah dihapus; fitur frontend yang memerlukan API tersebut tidak tersedia.

## 🏗️ Arsitektur

```
Local employee FE :3000 ─┐
Admin frontend    :3030 ─┼── Socket.IO/API VIP-2 :4000
                         └── Relay & printer lokal
```

`local-be` menggunakan PostgreSQL untuk autentikasi admin dan employee. Status relay disimpan secara lokal di `local-be/data/relay-state.json`.

## 🚀 Quick Start

### 1. Install Dependencies (First Time)

```bash
npm run install:all
```

### 2. Configure Environment Variables

**Backend lokal** (`local-be/.env`):

```bash
NODE_ENV="development"
SERVER_PORT=4000
PGHOST=127.0.0.1
PGPORT=5432
PGDATABASE=api_relay_auth
PGUSER=api_relay_app
PGPASSWORD=""
JWT_SECRET="isi-random-secret-minimal-32-karakter"
```

Database `api_relay_auth` dan role `api_relay_app` harus tersedia. Tabel akun dibuat otomatis oleh backend saat startup. Setelah konfigurasi database:

```bash
npm run seed:accounts
```

Perintah tersebut membuat akun awal `admin@local.test` dan `employee@local.test` dengan password sementara yang dicetak sekali di terminal.

**Frontend employee** (`local-fe/.env.local`) dan **admin frontend** (`cloud-fe/.env.local`):

```bash
NEXT_PUBLIC_API_URL="http://localhost:4000/api"
NEXT_PUBLIC_SOCKET_VIP2_URL="http://localhost:4000"
```

### 3. Run All Services

```bash
# Run all local services (local backend and both frontends)
npm run dev

# Or run the local backend only
npm run dev:backend

# Or run individual services
npm run dev:local-be  # Local backend only
npm run dev:local-fe  # Employee frontend only
npm run dev:frontend  # Admin frontend only
```

## 📦 Project Structure

```
local-billing-apps/
├── local-be/               # Local backend (Socket.io + PostgreSQL auth)
│   ├── src/
│   │   ├── services/       # Relay, printer, and local state services
│   │   ├── socket/         # Socket.io handlers
│   │   └── config/         # Configuration files
│   ├── data/
│   │   └── relay-state.json  # State tracking for all relays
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
├── cloud-fe/               # Admin frontend (Next.js)
│   └── package.json
├── cloud-be/               # Backend source copy for separate cloud configuration
│   └── package.json
│
└── package.json            # Root package.json (this file)
```

`cloud-be` is a source copy of `local-be` and is not included in local startup scripts. Local environment secrets, data, logs, dependencies, and build output are not copied; configure its environment independently before deploying it.

## 🛠️ Development Mode

Aplikasi di-set untuk development mode yang akan:

- ✅ Skip serial port initialization (tanpa STM32 hardware)
- ✅ Skip printer operations (tanpa USB printer)
- ✅ Mock relay hardware commands dengan console.log
- ✅ Enable hot reload untuk semua services

## 📋 Available Scripts

### Root Directory

```bash
npm run dev              # Run all services concurrently
npm run dev:backend      # Run local backend only
npm run dev:local-be     # Run local backend only
npm run dev:local-fe     # Run employee frontend only
npm run dev:frontend     # Run admin frontend only
npm run seed:accounts        # Create initial admin and employee accounts
npm run install:all      # Install dependencies for all services
npm run build:all        # Build all services for production
```

## 🔐 Default Ports

- **Frontend employee**: http://localhost:3000
- **Admin frontend**: http://localhost:3030
- **Local backend API**: http://localhost:4000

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

Login menggunakan akun PostgreSQL lokal. Fitur data lain yang memerlukan API VIP-1/PS tetap dinonaktifkan. Relay sessions are not saved as transactions.

## 🐛 Troubleshooting

### Port Already in Use

```bash
# Kill process on port 4000
lsof -ti:4000 | xargs kill -9

# Kill process on port 3000 (employee frontend)
lsof -ti:3000 | xargs kill -9

# Kill process on port 3030 (admin frontend)
lsof -ti:3030 | xargs kill -9
```

### Socket.io Connection Failed

1. Pastikan local backend sudah berjalan
2. Check NEXT_PUBLIC_SOCKET_VIP2_URL di `local-fe/.env.local`
3. Check browser console untuk error details

## 📝 Production Deployment

### Local backend

```bash
cd local-be
npm run build
NODE_ENV=production npm start
```

### Frontend employee

```bash
cd local-fe
npm run build
npm start
```

### Admin frontend

```bash
cd cloud-fe
npm run build
npm start
```

## 🎯 Tips

1. **Development tanpa Hardware**: Set `NODE_ENV=development` untuk skip hardware
2. **Monitor Logs**: Check log backend di `local-be/` untuk debugging
3. **Relay State**: Monitor `local-be/data/relay-state.json` untuk tracking relay status

## 📄 License

MIT

## 👤 Author

Hari
