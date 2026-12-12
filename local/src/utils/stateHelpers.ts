import { getRelayState } from "../services/relayState";
import {
  calculateHourlyRate,
  calculateCurrentPayment,
} from "../services/priceCalculator";
import { getSafeDate } from "../../../shared/utils/getSafeDate";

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
        customerName: null,
        hourlyRate: 0,
        currentPayment: 0,
        pendingPayment: null,
      };
      continue;
    }

    // Hitung hourly rate berdasarkan waktu relay dinyalakan (jika ON)
    // Jika OFF, gunakan waktu sekarang untuk menampilkan harga saat ini
    // Use startTime if relay is ON, otherwise use current time
    let timeForPricing: Date;
    if (r.on && r.startTime) {
      timeForPricing = getSafeDate(r.startTime);
    } else {
      // If OFF, use current time for pricing display
      timeForPricing = new Date();
    }

    const hourlyRate = calculateHourlyRate(
      r.pricingTiers,
      timeForPricing,
      r.billingTimezone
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
    // Use selectedPromoId if available, otherwise fall back to promoId
    const activePromoId = (r as any).selectedPromoId || r.promoId || null;
    const promosData = r.promos || [];

    const paymentData = calculateCurrentPayment(
      activePromoId,
      promosData,
      runningTimeSeconds,
      hourlyRate,
      r.pricingTiers,
      timeForPricing.getTime(),
      r.billingTimezone
    );

    let endTimeMs = r.endTime instanceof Date ? r.endTime.getTime() : r.endTime;
    state[key] = {
      ...r,
      remaining: endTimeMs ? Math.max(0, endTimeMs - now) : 0,
      running: runningTimeSeconds * 1000, // konversi ke ms untuk konsistensi
      hourlyRate,
      currentPayment: paymentData.amount,
    };
  }
  return state;
};
