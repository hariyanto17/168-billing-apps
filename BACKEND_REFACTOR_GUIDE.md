# Backend Struktur Folder - Refactor Cleanup

## 📂 Struktur Baru

```
backend/src/
├── app.js                      # Entry point utama (clean & lean)
├── priceCalculator.js          # Price calculation logic
│
├── config/                     # Konfigurasi aplikasi
│   ├── constants.js           # Constants yang digunakan di seluruh app
│   ├── firebase.js            # Firebase initialization & setup
│   └── serial.js              # Serial port initialization & setup
│
├── services/                   # Business logic & operations
│   ├── relayState.js          # Relay state management
│   ├── firebaseService.js     # Firebase operations (save transaction)
│   └── relayService.js        # Relay hardware operations & state persistence
│
└── socket/
    └── socketHandler.js       # Socket.io event handlers
```

## 📄 Deskripsi File

### Core Files

- **`app.js`** - Entry point yang bersih dan ringkas
  - Initialize semua service (Firebase, Serial, Relay State)
  - Setup Socket.io handlers
  - Setup broadcast loop
  - Graceful shutdown handling

### Config

- **`constants.js`** - Semua konstanta & paths

  - RELAY_COUNT, SERVER_PORT, BAUD_RATE, dll
  - Terpusat, mudah di-maintain

- **`firebase.js`** - Firebase setup

  - `initializeFirebase()` - Setup Firebase Admin
  - `getDb()` - Get Firestore instance

- **`serial.js`** - Serial port setup
  - `initializeSerialPort()` - Setup serial communication
  - `getSerialPort()` - Get serial port instance

### Services

- **`relayState.js`** - State management

  - `initializeRelayState()` - Initialize relay state
  - `getRelayState()` / `getRelay(n)` - Get state
  - `updateRelayState(n, updates)` - Update state
  - `setRelayTimer()`, `clearRelayTimer()`, `resetRelay()` - Timer management

- **`firebaseService.js`** - Firebase operations

  - `saveTransaction(data)` - Save transaction ke Firestore
  - Semua logic Firebase ada di sini

- **`relayService.js`** - Relay hardware operations & persistence
  - `sendRelay(relayNumber, on)` - Send command ke hardware
  - `handleRelayTimeout(relayNumber, broadcastFn)` - Handle auto timeout
  - `saveStateToFile()` - Save state ke file
  - `loadStateFromFile(broadcastFn)` - Load & recover state saat startup

### Socket Handlers

- **`socketHandler.js`** - Socket.io event handlers
  - `setupSocketHandlers(io, broadcastFn)` - Setup all socket events
  - Handle: connection, control_relay event
  - Semua socket logic di satu tempat

## 🔄 Data Flow

```
┌─────────────────┐
│  Frontend App   │
└────────┬────────┘
         │ (socket.emit control_relay)
         │
    ┌────▼────────────────────┐
    │  socketHandler.js       │
    │  - handle connection    │
    │  - handle control_relay │
    └────┬──────────────────┬─┘
         │                  │
    ┌────▼─────────────┐   ┌──▼──────────────────┐
    │ relayService.js  │   │ firebaseService.js  │
    │ - sendRelay()    │   │ - saveTransaction() │
    │ - handle timeout │   │                     │
    │ - persist state  │   └─────────────────────┘
    └────┬─────────────┘
         │
    ┌────▼──────────────────┐
    │ relayState.js         │
    │ - manage state        │
    │ - manage timers       │
    └───────────────────────┘
```

## 🎯 Keuntungan Refactor

1. **Separation of Concerns** - Setiap file punya tanggung jawab spesifik
2. **Easier Testing** - Function lebih kecil, lebih mudah di-test
3. **Maintainability** - Kode lebih organized, mudah dipahami
4. **Scalability** - Mudah menambah feature baru tanpa mengubah file lain
5. **Reusability** - Function dapat digunakan di multiple places
6. **Error Handling** - Error lebih terlokalisir dan mudah di-debug

## 📊 Comparison

### Sebelum (app.js lama)

- 1 file, 416 lines
- Firebase setup, serial setup, relay logic, socket handlers semuanya campur

### Sesudah

- 8 files, total ~550 lines
- Setiap concern terpisah dengan jelas
- Mudah navigasi dan maintain

## 🚀 Migrasi & Testing

✅ Semua file sudah dibuat
✅ No errors saat build
✅ Server startup berhasil
✅ Socket.io connection berhasil

### Backward Compatibility

Semua fungsionalitas tetap sama, hanya struktur kode yang berubah.

## 📝 Notes

- File `app_old.js` di-backup untuk reference
- Gunakan constants.js untuk global values
- Import function spesifik dari services, jangan import seluruh module
- Jika ingin menambah feature, identifikasi service mana yang perlu di-update

## 🔧 Useful Commands

```bash
# Start server
npm start

# Check for errors
node --check src/app.js

# Kill process on port 2104
lsof -i :2104 | grep LISTEN | awk '{print $2}' | xargs kill -9
```
