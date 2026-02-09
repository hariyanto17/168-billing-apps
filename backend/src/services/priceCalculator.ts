/**
 * Backend Price Calculator
 * Replicate dari frontend priceCalculator.ts
 * Menghitung hourly rate dan payment berdasarkan waktu running dan promo
 */

export interface PricingTier {
  from: string;
  to: string;
  price: number;
}

export interface Promo {
  id: string;
  name: string;
  price: number;
}

export interface PaymentDetails {
  amount: number;
  pricingType: "promo" | "hourly";
  promoName?: string | null;
  completedHours?: number;
  remainingMinutes?: number;
  hourlyRate?: number;
}

/**
 * Helper: Convert UTC timestamp ke waktu lokal Makassar (WITA/UTC+8)
 */
const getTimeStringInMakassar = (timeMs: number): string => {
  const date = new Date(timeMs);
  const makassarTime = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Makassar' }));
  return `${String(makassarTime.getHours()).padStart(2, "0")}:${String(
    makassarTime.getMinutes()
  ).padStart(2, "0")}`;
};

/**
 * Menghitung hourly rate berdasarkan pricing tiers dan waktu spesifik
 */
export const calculateHourlyRate = (pricingTiers: PricingTier[], timeMs?: number): number => {
  if (!pricingTiers || pricingTiers.length === 0) {
    return 0;
  }

  // Gunakan waktu yang diberikan, atau waktu sekarang jika tidak ada
  const targetTimeMs = timeMs || Date.now();
  const currentTime = getTimeStringInMakassar(targetTimeMs);

  const activeTier = pricingTiers.find(({ from, to }) => {
    // Handle overnight tier (e.g., 18:00 - 02:00)
    if (from > to) {
      return currentTime >= from || currentTime <= to;
    }
    // Handle normal tier (e.g., 10:00 - 17:59)
    return currentTime >= from && currentTime <= to;
  });

  return activeTier
    ? activeTier.price
    : pricingTiers[pricingTiers.length - 1]?.price || 0;
};

/**
 * Menghitung payment saat relay dimatikan
 */
export const calculateCurrentPayment = (
  selectedPromoId: string | null,
  promos: Promo[],
  runningTimeSeconds: number,
  hourlyRate: number
): PaymentDetails => {
  // Jika ada promo yang dipilih
  if (selectedPromoId) {
    const promo = promos.find((p) => p.id === selectedPromoId);
    return {
      amount: promo ? promo.price : 0,
      pricingType: "promo",
      promoName: promo ? promo.name : null,
    };
  }

  // Hitung berdasarkan hourly rate
  const totalMinutes = runningTimeSeconds / 60;
  const completedHours = Math.floor(totalMinutes / 60);
  const priceForCompletedHours = completedHours * hourlyRate;
  const remainingMinutes = totalMinutes % 60;

  let priceForRemainingMinutes = 0;
  if (remainingMinutes > 10) {
    const billableBlocks = Math.ceil(remainingMinutes / 10);
    priceForRemainingMinutes = billableBlocks * (hourlyRate / 6);
  }

  const basePayment = priceForCompletedHours + priceForRemainingMinutes;
  const amount = Math.ceil(basePayment / 1000) * 1000;

  return {
    amount,
    pricingType: "hourly",
    completedHours,
    remainingMinutes,
    hourlyRate,
  };
};

/**
 * Fungsi helper untuk menghitung amount dengan data yang sudah ada
 */
export const calculateFinalPayment = (
  relayData: any,
  runningTimeSeconds: number
): PaymentDetails => {
  const { metadata = {}, pricingTiers = [], promos = [], startTime } = relayData;
  const { selectedPromoId } = metadata;

  // Hitung hourly rate berdasarkan waktu saat relay dinyalakan (startTime)
  const hourlyRate = calculateHourlyRate(pricingTiers, startTime);

  // Hitung payment
  return calculateCurrentPayment(
    selectedPromoId,
    promos,
    runningTimeSeconds,
    hourlyRate
  );
};
