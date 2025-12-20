# State Persistence & Recovery Guide

## Masalah yang Diselesaikan

Ketika aplikasi crash dan di-restart oleh PM2, semua data `relayState` yang menyimpan status relay akan **hilang** karena hanya tersimpan di memory. Ini menyebabkan:

- ❌ Relay yang sedang aktif menjadi offline
- ❌ Timer yang sedang berjalan di-reset
- ❌ Data metadata (customer info, payment type) hilang

## Solusi: File-Based State Persistence

Aplikasi sekarang otomatis:

1. **Simpan state ke file** setiap kali ada perubahan pada relay
2. **Load state dari file** saat aplikasi startup
3. **Recover active timers** dengan sisa waktu yang akurat

### Cara Kerja

```
┌─────────────────────┐
│ Relay State Change  │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────────────┐
│ saveStateToFile()           │
│ - Tulis ke data/relay-state.json
└──────────┬──────────────────┘
           │
    ┌──────┴──────┐
    │             │
    ▼             ▼
  CLIENT    FIRESTORE LOG
```

### File Structure

```
billiard-app/
├── src/
│   └── app.js
├── data/
│   └── relay-state.json  ← File persistent state
├── package.json
└── ...
```

### Contoh relay-state.json

```json
{
  "1": {
    "on": true,
    "endTime": 1703000000000,
    "startTime": 1702999500000,
    "metadata": {
      "customerName": "John Doe",
      "paymentType": "cash",
      "price": 50000
    }
  },
  "2": {
    "on": false,
    "endTime": null,
    "startTime": null,
    "metadata": null
  }
}
```

## Fitur Details

### 1. Simpan State Otomatis

- **Setiap perubahan relay**: Ketika relay ON/OFF, state langsung disimpan
- **Setiap timeout**: Ketika timer habis dan relay dimatikan, state disimpan
- **Format JSON**: Mudah dibaca dan debug

### 2. Recovery Saat Startup

```javascript
// app.js startup
loadStateFromFile()  // Dipanggil sebelum server listen
  ├─ Cek apakah relay-state.json ada
  ├─ Load setiap relay state
  ├─ Validate sisa waktu
  └─ Re-setup timer untuk relay aktif
```

### 3. Timer Recovery Logic

Ketika relay masih aktif setelah restart:

- ✅ Hitung sisa waktu: `remaining = endTime - now`
- ✅ Jika `remaining > 0`: Set timer baru dengan sisa waktu tersebut
- ✅ Jika `remaining ≤ 0`: Matikan relay langsung
- ✅ Metadata preserved untuk logging

## Testing Recovery

### Test 1: Crash saat Relay Aktif

```bash
# Terminal 1: Start server
node src/app.js

# Terminal 2: Aktifkan relay dengan duration 30 detik
# (Kirim: { relay: 1, on: true, duration: 30000, customerName: "Test" })

# Terminal 1: CTRL+C (stop process) setelah 10 detik

# Terminal 1: Restart server
node src/app.js
# Lihat logs: "Relay 1 masih aktif. Sisa waktu: 20s"
# Relay akan otomatis OFF setelah 20 detik
```

### Test 2: Check File State

```bash
# Lihat file yang tersimpan
cat data/relay-state.json
```

### Test 3: dengan PM2

```bash
# Install PM2
npm install pm2 --save-dev

# Start dengan PM2 config
pm2 start ecosystem.config.js

# Monitor
pm2 logs billiard-app

# Matikan process dan lihat auto-restart
pm2 restart billiard-app
```

## Configuration

### File Path

Default: `data/relay-state.json` (relative ke project root)

Untuk mengubah, edit di `src/app.js`:

```javascript
const STATE_FILE = path.join(__dirname, "..", "data", "relay-state.json");
```

### Auto-save Interval

Saat ini: **Setiap perubahan relay** (instant save)

Jika ingin batched save untuk performa:

```javascript
// Tambahan di app.js
let saveStateTimer = null;
const debouncedSave = () => {
  clearTimeout(saveStateTimer);
  saveStateTimer = setTimeout(saveStateToFile, 1000); // batch setiap 1 detik
};
// Gunakan debouncedSave() instead of saveStateToFile()
```

## Error Handling

### Jika file state corrupt

- ✅ Aplikasi akan log error tapi tetap berjalan
- ✅ Relay dimulai dengan state clean
- ✅ Tidak ada fatal crash

### Jika disk penuh

- ✅ File write error di-log
- ✅ Aplikasi tetap berjalan (tanpa persistence sementara)
- ✅ Setelah disk ada space, file akan disave kembali

## Logs Output

```
   [State] File state ditemukan, melakukan recovery...
   [State] Relay 1 masih aktif. Sisa waktu: 25s
   [State] Recovery selesai.
   [State] Tersimpan ke file: .../data/relay-state.json
```

## Production Deployment

### Dengan PM2

```bash
# Install PM2 global
npm install pm2 -g

# Start dengan config
pm2 start ecosystem.config.js --env production

# Setup auto-start pada boot
pm2 startup
pm2 save

# Check status
pm2 status
```

### Backup State

```bash
# Backup file state berkala
cp data/relay-state.json data/relay-state.backup.json
```

### Monitoring

```bash
# Monitor real-time
pm2 monit

# View logs
pm2 logs billiard-app
```

## Summary

| Aspek                  | Sebelum         | Sesudah                       |
| ---------------------- | --------------- | ----------------------------- |
| Crash saat relay aktif | ❌ State hilang | ✅ State di-recover           |
| Timer setelah crash    | ❌ Reset        | ✅ Continue dengan sisa waktu |
| Metadata               | ❌ Hilang       | ✅ Preserved                  |
| Production Ready       | ⚠️ Partial      | ✅ Ready                      |

---

**Status**: Ready for production with PM2
