# Backend Payment Calculation Implementation

## Ringkasan Perubahan

Implementasi perhitungan amount di backend saat relay mati otomatis, sesuai dengan logika yang ada di frontend.

## File yang Dibuat/Dimodifikasi

### 1. Backend: `/backend/src/priceCalculator.js` (BARU)

File utility yang berisi logika perhitungan harga:

- `calculateHourlyRate(pricingTiers)` - Hitung hourly rate berdasarkan waktu saat ini
- `calculateCurrentPayment(selectedPromoId, promos, runningTimeSeconds, hourlyRate)` - Hitung payment (bisa promo atau hourly)
- `calculateFinalPayment(relayData, runningTimeSeconds)` - Helper untuk menghitung final payment dengan data relay yang ada

**Return Value:**

```javascript
{
  amount: number,           // Total amount yang harus dibayar (dalam IDR)
  pricingType: 'promo' | 'hourly',  // Jenis pricing yang digunakan
  promoName?: string,       // Nama promo (jika ada)
  completedHours?: number,  // Jam yang terselesaikan (untuk hourly)
  remainingMinutes?: number,// Menit sisa (untuk hourly)
  hourlyRate?: number       // Hourly rate yang digunakan
}
```

### 2. Backend: `/backend/src/app.js` (DIMODIFIKASI)

#### Import

- Tambah import `priceCalculator.js`:
  ```javascript
  import { calculateFinalPayment } from "./priceCalculator.js";
  ```

#### Struktur `relayState`

Ditambah dua property baru:

```javascript
relayState[i] = {
  on: false,
  endTime: null,
  startTime: null,
  timer: null,
  metadata: null,
  pricingTiers: [], // BARU: Simpan pricing tiers dari frontend
  promos: [], // BARU: Simpan list promo dari frontend
};
```

#### `saveTransaction(data)` Function

Diupdate untuk menerima dan menyimpan:

- `totalAmount` - Amount yang dihitung
- `pricingType` - 'promo' atau 'hourly'
- `promoName` - Nama promo (jika pakai promo)
- `durationSeconds` - Durasi dalam seconds

#### `control_relay` Handler

Ketika relay di-ON:

- Terima `pricingTiers`, `promos`, `selectedPromoId` dari frontend
- Simpan ke `relayState[relay]`

Ketika relay di-OFF (manual atau otomatis timeout):

- Hitung `runningTimeSeconds` dari start sampai end
- Panggil `calculateFinalPayment()` untuk hitung amount
- Simpan transaction dengan `totalAmount` dan `pricingType`

### 3. Frontend: `/frontend/src/components/psRelaycard/index.tsx` (DIMODIFIKASI)

#### `emitSocketEvent()` Function

Tambah 3 property baru saat emit ke backend:

```javascript
const data = {
  // ... existing fields ...
  pricingTiers, // BARU
  promos, // BARU
  selectedPromoId, // BARU
};
```

## Alur Kerja

### Saat User Mulai Game (relay ON):

1. Frontend kirim `pricingTiers`, `promos`, `selectedPromoId` ke backend via socket
2. Backend simpan ke `relayState[relay]`
3. Timer dimulai

### Saat Relay Mati (timeout atau manual):

1. Backend hitung `runningTimeSeconds` = `endTime - startTime`
2. Backend panggil `calculateFinalPayment()` dengan:
   - `relayState[relay]` (berisi pricingTiers, promos, metadata dengan selectedPromoId)
   - `runningTimeSeconds`
3. Dapat hasil:
   - `amount` - Total yang harus dibayar
   - `pricingType` - 'promo' atau 'hourly'
   - `promoName` - Nama promo (jika ada)
4. Simpan transaction ke Firebase dengan fields tersebut
5. Log di console dengan detail lengkap

## Contoh Flow

### Scenario 1: Bayar dengan Promo

```
Frontend mengirim:
{
  selectedPromoId: "promo123",
  pricingTiers: [...],
  promos: [{id: "promo123", name: "5 Jam", price: 100000}, ...],
  duration: 18000000ms (5 jam)
}

Relay timeout setelah 1 jam berjalan.
Backend hitung:
- selectedPromoId ada = gunakan promo
- amount = 100000 IDR
- pricingType = 'promo'
- promoName = '5 Jam'

Firebase log:
{
  totalAmount: 100000,
  pricingType: 'promo',
  promoName: '5 Jam',
  durationSeconds: 3600,
  customerName: 'Budi',
  ...
}
```

### Scenario 2: Bayar dengan Hourly Rate

```
Frontend mengirim:
{
  selectedPromoId: null,
  pricingTiers: [{from: '08:00', to: '17:59', price: 20000}, ...],
  promos: [...],
  duration: Infinity (open, tidak ada durasi)
}

Relay dimatikan setelah 1 jam 45 menit berjalan (105 menit).
Backend hitung:
- selectedPromoId = null = gunakan hourly
- Completed hours = 1 jam = 1 * 20000 = 20000
- Remaining minutes = 45 menit (> 10) = 5 blocks * (20000/6) = 16666.67 → dibulatkan
- Total = ceil(sum / 1000) * 1000 = 37000 IDR
- pricingType = 'hourly'

Firebase log:
{
  totalAmount: 37000,
  pricingType: 'hourly',
  hourlyRate: 20000,
  durationSeconds: 6300,
  customerName: 'Ani',
  ...
}
```

## Database Schema (Firebase)

Tambahan fields di collection `transactions`:

```
{
  totalAmount: number,        // Amount yang dihitung
  pricingType: string,        // 'promo' atau 'hourly'
  promoName?: string,         // Nama promo jika ada
  durationSeconds: number,    // Durasi dalam detik
  // ... existing fields ...
}
```

## Testing Checklist

- [ ] Relay ON dengan promo, timeout otomatis → cek Firebase totalAmount & pricingType
- [ ] Relay ON dengan hourly, timeout otomatis → cek Firebase calculation
- [ ] Relay ON dengan promo, matikan manual sebelum timeout → cek calculation
- [ ] Relay ON dengan hourly, matikan manual sebelum timeout → cek calculation
- [ ] Backend restart dengan relay masih ON → recovery dengan correct calculation
- [ ] Console log menampilkan amount dan pricing type saat relay mati
