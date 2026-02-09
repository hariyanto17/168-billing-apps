# Fitur Power Outage Recovery

## Deskripsi
Fitur ini memastikan bahwa relay yang sedang aktif akan otomatis kembali menyala dengan sisa waktu yang tersisa setelah terjadi mati lampu atau server restart.

## Cara Kerja

### 1. State Persistence
- Setiap kali ada perubahan state relay, aplikasi menyimpan data ke file `backend/data/relay-state.json`
- State disimpan secara berkala setiap interval broadcast (ketika ada relay aktif)
- State juga disimpan saat:
  - Relay dinyalakan
  - Relay dimatikan
  - Timer berakhir
  - Server shutdown gracefully

### 2. Recovery Process
Saat aplikasi di-restart (setelah mati lampu atau crash):

1. **Load State**: Aplikasi membaca file `relay-state.json`
2. **Cek Waktu**: Untuk setiap relay yang `on: true`, aplikasi mengecek:
   - `endTime` (kapan relay seharusnya mati)
   - Waktu sekarang
3. **Perhitungan Sisa Waktu**:
   ```
   sisaWaktu = endTime - waktuSekarang
   ```

4. **Tindakan Berdasarkan Sisa Waktu**:
   
   **a) Jika masih ada sisa waktu (sisaWaktu > 0)**:
   - ✅ Nyalakan relay hardware secara fisik
   - ⏱️ Set timer dengan sisa waktu yang tersisa
   - 📢 Update state ke frontend
   - ✅ Relay akan otomatis mati sesuai jadwal

   **b) Jika waktu sudah habis (sisaWaktu ≤ 0)**:
   - 🔴 Matikan relay hardware (jika masih menyala)
   - 🧹 Reset state relay
   - 💾 Transaksi sudah tersimpan saat timeout

## Contoh Skenario

### Skenario 1: Relay Masih Punya Sisa Waktu
```
Waktu mulai: 10:00 (startTime: 1738828800000)
Durasi: 60 menit
Waktu seharusnya selesai: 11:00 (endTime: 1738832400000)

Mati lampu pada: 10:40 (sudah berjalan 40 menit)
Listrik kembali pada: 11:40 (mati 1 jam)

Perhitungan saat aplikasi restart (11:40):
- sisaWaktu = 11:00 - 11:40 = -40 menit
- sisaWaktu < 0 → Waktu sudah habis
- Aksi: Matikan relay, state direset
```

### Skenario 2: Relay Masih Aktif
```
Waktu mulai: 10:00 (startTime: 1738828800000)
Durasi: 120 menit (2 jam)
Waktu seharusnya selesai: 12:00 (endTime: 1738836000000)

Mati lampu pada: 10:40 (sudah berjalan 40 menit)
Listrik kembali pada: 10:50 (mati 10 menit)

Perhitungan saat aplikasi restart (10:50):
- sisaWaktu = 12:00 - 10:50 = 70 menit
- sisaWaktu > 0 → Masih ada sisa waktu
- Aksi: Nyalakan relay, set timer 70 menit
- Relay akan otomatis mati pada 12:00
```

### Skenario 3: Mati Lampu Lama, Waktu Habis Saat Mati
```
Waktu mulai: 10:00
Durasi: 60 menit
Waktu seharusnya selesai: 11:00

Mati lampu pada: 10:40
Listrik kembali pada: 14:00 (mati 3 jam 20 menit)

Perhitungan saat aplikasi restart (14:00):
- sisaWaktu = 11:00 - 14:00 = -3 jam
- sisaWaktu < 0 → Waktu sudah habis sejak lama
- Aksi: Pastikan relay mati, state direset
- Transaksi tidak disimpan (karena timeout sudah expired)
```

## File-file yang Terlibat

### 1. `/backend/src/services/relayService.ts`
- **`saveStateToFile()`**: Menyimpan state ke file JSON
- **`loadStateFromFile()`**: Membaca state dan melakukan recovery
  - Nyalakan relay hardware jika masih ada sisa waktu
  - Matikan relay jika waktu sudah habis
  - Set timer ulang dengan sisa waktu

### 2. `/backend/src/app.ts`
- Load state saat aplikasi start
- Simpan state secara berkala pada interval broadcast
- Simpan state saat graceful shutdown (SIGINT/SIGTERM)

### 3. `/backend/src/socket/socketHandler.ts`
- Simpan state setiap kali ada perubahan relay
- Handle manual on/off relay
- Handle timeout relay

### 4. `/backend/data/relay-state.json`
File JSON yang menyimpan state semua relay:
```json
{
  "1": {
    "on": true,
    "startTime": 1738828800000,
    "endTime": 1738832400000,
    "metadata": { ... },
    "pricingTiers": [ ... ],
    "promos": [ ... ]
  }
}
```

## Testing

### Test Manual
1. Nyalakan relay dengan durasi 10 menit
2. Tunggu 5 menit
3. Matikan server dengan `Ctrl+C` atau matikan listrik
4. Nyalakan kembali server
5. Verifikasi:
   - ✅ Relay menyala kembali secara fisik
   - ✅ Timer countdown menunjukkan sisa 5 menit
   - ✅ Relay mati otomatis setelah 5 menit

### Test Edge Cases
1. **Mati lampu lama**: Set timer 10 menit, mati 30 menit, pastikan relay tidak nyala
2. **Mati lampu sebentar**: Set timer 60 menit, mati 1 menit, relay harus nyala kembali
3. **Multiple relays**: Nyalakan beberapa relay, pastikan semua recovery dengan benar

## Logs
Aplikasi akan menampilkan log recovery:
```
[State] File state ditemukan, melakukan recovery...
[State] Relay 3 masih aktif. Sisa waktu: 1200s
[State] ✅ Relay 3 berhasil dinyalakan kembali setelah mati lampu
[State] Recovery selesai.
```

Atau jika gagal:
```
[State] ❌ Gagal menyalakan relay 3 setelah recovery: Serial port tidak terbuka
```

## Limitasi
1. State hanya disimpan saat:
   - Ada broadcast (interval)
   - Ada perubahan relay
   - Graceful shutdown
   
   Jika listrik mati mendadak TANPA graceful shutdown, state terakhir yang tersimpan adalah dari interval broadcast terakhir.

2. Jika file `relay-state.json` corrupt atau hilang, recovery tidak bisa dilakukan.

3. Serial port harus tersedia saat recovery. Jika hardware tidak ready, relay state akan di-set tapi hardware mungkin tidak menyala.
