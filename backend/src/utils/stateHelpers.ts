import { getRelayState } from "../services/relayState";
import {
  calculateHourlyRate,
  calculateCurrentPayment,
} from "../services/priceCalculator";

/**
 * Mengirimkan state publik ke semua client dengan detail lengkap
 * Termasuk hourlyRate dan currentPayment untuk ditampilkan di frontend
 * Gunakan di app.ts dan socketHandler.ts untuk broadcast dan emit
 */
export const getPublicStateWithPayment = () => {
  const state: Record<string, any> = {};
  const relayState = getRelayState();
  const now = Date.now();

  for (const key in relayState) {
    const r = relayState[key];

    // Kirim state untuk semua relay, bahkan yang belum ter-initialize (OFF state)
    if (!r) {
      state[key] = {
        on: false,
        endTime: null,
        remaining: 0,
        running: 0,
        customerName: "Guest",
        hourlyRate: 0,
        currentPayment: 0,
        pendingPayment: null,
      };
      continue;
    }

    // Hitung hourly rate berdasarkan waktu relay dinyalakan (jika ON)
    // Jika OFF, gunakan waktu sekarang untuk menampilkan harga saat ini

    // Ensure startTime is a number (timestamp)
    const startTimeMs = r.on && r.startTime instanceof Date
      ? r.startTime.getTime()
      : (r.on && typeof r.startTime === 'number' ? r.startTime : undefined);

    const hourlyRate = calculateHourlyRate(
      r.pricingTiers,
      startTimeMs
    );

    // Hitung running time dalam detik
    let runningTimeSeconds = 0;
    if (r.on && r.startTime) {
      let startMs = r.startTime instanceof Date ? r.startTime.getTime() : r.startTime;
      if (typeof startMs === 'number') {
        runningTimeSeconds = Math.floor((now - startMs) / 1000);
      }
    }
    // Hitung current payment
    const paymentData = calculateCurrentPayment(
      r.promoId || null,
      r.promos,
      runningTimeSeconds,
      hourlyRate
    );

    // Exclude the timer object, which is not serializable and causes circular reference issues.
    const { timer, ...publicRelayData } = r;

    let endTimeMs = r.endTime instanceof Date ? r.endTime.getTime() : r.endTime;
    state[key] = {
      ...publicRelayData,
      remaining: endTimeMs ? Math.max(0, endTimeMs - now) : 0,
      running: runningTimeSeconds * 1000, // konversi ke ms untuk konsistensi
      hourlyRate,
      currentPayment: paymentData.amount,
    };
  }
  return state;
};
