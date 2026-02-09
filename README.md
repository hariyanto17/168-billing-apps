# 168 Billing Apps

Aplikasi billing untuk VIP-1 dan VIP-2 billiard rooms dengan PostgreSQL database.

## 🏗️ Arsitektur

```
┌─────────────────────────────────────────────────────┐
│                   Frontend (VIP-2)                  │
│              Next.js - Port 3000                    │
│         Single Socket.io Connection                 │
└────────────┬────────────────────────────────────────┘
             │
             ├─ Socket.io ──────────────────────┐
             │                                  │
             │                                  ↓
┌────────────▼────────────┐      ┌─────────────────────────┐
│   Backend VIP-1         │      │   Backend VIP-2         │
│   Port: 3001            │◄─────│   Port: 2104            │
│   - PostgreSQL          │ API  │   - Socket.io Server    │
│   - REST API Only       │      │   - State Tracking      │
│   - Relay VIP-1         │      │   - Relay VIP-2         │
│                         │      │   - Printer (Local)     │
└─────────────────────────┘      └─────────────────────────┘
```

## 🚀 Quick Start

### 1. Install Dependencies (First Time)

```bash
npm run install:all
```

### 2. Setup Database (Backend VIP-1)

```bash
# Copy .env example
cd backend-vip-1
cp .env.example .env

# Edit .env with your PostgreSQL credentials
# Then run migrations
npm run prisma:migrate

# (Optional) Open Prisma Studio to view/edit data
npm run prisma:studio
```

### 3. Configure Environment Variables

**Backend VIP-1** (`backend-vip-1/.env`):

```bash
DATABASE_URL="postgresql://postgres:password@localhost:5432/billiard_kasir"
NODE_ENV="development"
SERVER_PORT=3001
```

**Backend VIP-2** (`backend/.env`):

```bash
NODE_ENV="development"
VIP_BACKEND_URL="http://localhost:3001"
SERVER_PORT=2104
```

**Frontend** (`frontend/.env.local`):

```bash
NEXT_PUBLIC_VIP1_BACKEND_URL="http://localhost:3001"
NEXT_PUBLIC_SOCKET_VIP2_URL="http://localhost:2104"
```

### 4. Run All Services

```bash
# Run all services (VIP-1 Backend, VIP-2 Backend, Frontend)
npm run dev

# Or run backend services only
npm run dev:backend

# Or run individual services
npm run dev:vip1      # Backend VIP-1 only
npm run dev:vip2      # Backend VIP-2 only
npm run dev:frontend  # Frontend only
```

## 📦 Project Structure

```
168-billing-apps/
├── backend-vip-1/          # VIP-1 Backend (PostgreSQL + REST API)
│   ├── prisma/             # Database schema & migrations
│   ├── src/
│   │   ├── modules/        # API modules (auth, tables, promos, etc)
│   │   ├── config/         # Configuration files
│   │   └── utils/          # Utilities
│   └── package.json
│
├── backend/                # VIP-2 Backend (Socket.io + Printer)
│   ├── src/
│   │   ├── services/       # Services (relay, printer, vip1ApiService)
│   │   ├── socket/         # Socket.io handlers
│   │   └── config/         # Configuration files
│   ├── data/
│   │   └── relay-state.json  # State tracking for all relays
│   └── package.json
│
├── frontend/               # Frontend (Next.js)
│   ├── src/
│   │   ├── app/            # Next.js app router
│   │   ├── components/     # React components
│   │   ├── lib/            # Redux, APIs
│   │   └── hooks/          # Custom hooks
│   └── package.json
│
└── package.json            # Root package.json (this file)
```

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
npm run dev:backend      # Run both backend services only
npm run dev:vip1         # Run VIP-1 backend only
npm run dev:vip2         # Run VIP-2 backend only
npm run dev:frontend     # Run frontend only
npm run install:all      # Install dependencies for all services
npm run build:all        # Build all services for production
npm run prisma:generate  # Generate Prisma client
npm run prisma:migrate   # Run database migrations
npm run prisma:studio    # Open Prisma Studio
```

## 🔐 Default Ports

- **Frontend**: http://localhost:3000
- **Backend VIP-1**: http://localhost:3001
- **Backend VIP-2**: http://localhost:2104

## 🗄️ Database Management

### Create New Migration

```bash
cd backend-vip-1
npx prisma migrate dev --name your_migration_name
```

### Reset Database (Development Only)

```bash
cd backend-vip-1
npx prisma migrate reset
```

### View Database

```bash
npm run prisma:studio
```

## 📡 API Endpoints

### Backend VIP-1 (Port 3001)

- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration
- `GET /api/tables` - Get all tables
- `GET /api/promos` - Get all promos
- `GET /api/reservations` - Get all reservations
- `POST /api/relay/control` - Control VIP-1 relay
- `GET /transaction` - Get all transactions
- `POST /transaction` - Create transaction

### Backend VIP-2 (Port 2104)

- Socket.io Events:
  - `control_relay` - Control relay (VIP-1 or VIP-2)
  - `request_initial_state` - Request relay states
  - `transfer_relay` - Transfer relay operation
  - `resolve_payment` - Resolve pending payment
  - `sync_reservations` - Sync reservations

## 🔄 Data Flow

### Relay Control VIP-1

```
Frontend → Socket (VIP-2) → VIP-1 REST API → Hardware
                ↓
         Track in relay-state.json
                ↓
         Broadcast to Frontend
```

### Relay Control VIP-2

```
Frontend → Socket (VIP-2) → Local Hardware (STM32)
                ↓
         Track in relay-state.json
                ↓
         Broadcast to Frontend
```

### Authentication

```
Frontend → VIP-1 REST API → PostgreSQL
```

### Transactions

```
Frontend → Socket (VIP-2) → VIP-1 REST API → PostgreSQL
                                    ↓
                              Print Receipt (VIP-2)
```

## 🐛 Troubleshooting

### Port Already in Use

```bash
# Kill process on port 3001
lsof -ti:3001 | xargs kill -9

# Kill process on port 2104
lsof -ti:2104 | xargs kill -9

# Kill process on port 3000
lsof -ti:3000 | xargs kill -9
```

### Database Connection Error

1. Pastikan PostgreSQL sudah running
2. Check DATABASE_URL di `backend-vip-1/.env`
3. Test connection: `psql -U postgres -h localhost`

### Socket.io Connection Failed

1. Pastikan Backend VIP-2 sudah running
2. Check NEXT_PUBLIC_SOCKET_VIP2_URL di `frontend/.env.local`
3. Check browser console untuk error details

## 📝 Production Deployment

### Backend VIP-1 (Server)

```bash
cd backend-vip-1
npm run build
NODE_ENV=production npm start
```

### Backend VIP-2 (Kasir)

```bash
cd backend
npm run build
NODE_ENV=production npm start
```

### Frontend (Kasir)

```bash
cd frontend
npm run build
npm start
```

## 🎯 Tips

1. **Development tanpa Hardware**: Set `NODE_ENV=development` untuk skip hardware
2. **Monitor Logs**: Check `backend/logs/` dan `backend-vip-1/logs/` untuk debugging
3. **Relay State**: Monitor `backend/data/relay-state.json` untuk tracking relay status
4. **Database Changes**: Selalu run `prisma:generate` setelah schema changes

## 📄 License

MIT

## 👤 Author

Hari
