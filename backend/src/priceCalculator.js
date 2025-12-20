/**
 * Backend Price Calculator
 * Replicate dari frontend priceCalculator.ts
 * Menghitung hourly rate dan payment berdasarkan waktu running dan promo
 */

/**
 * Menghitung hourly rate berdasarkan pricing tiers dan waktu saat ini
 * @param {Array} pricingTiers - Array of {from, to, price}
 * @returns {number} Hourly rate untuk waktu saat ini
 */
export const calculateHourlyRate = (pricingTiers) => {
  if (!pricingTiers || pricingTiers.length === 0) {
    return 0;
  }

  const now = new Date();
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;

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
    : pricingTiers[pricingTiers.length - 1].price;
};

/**
 * Menghitung payment saat relay dimatikan
 * @param {string|null} selectedPromoId - ID promo yang dipilih (null jika hourly)
 * @param {Array} promos - Array of promo objects
 * @param {number} runningTimeSeconds - Total waktu running dalam seconds
 * @param {number} hourlyRate - Current hourly rate
 * @returns {Object} { amount: number, pricingType: 'promo' | 'hourly' }
 */
export const calculateCurrentPayment = (
  selectedPromoId,
  promos,
  runningTimeSeconds,
  hourlyRate
) => {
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
 * @param {Object} relayData - Data relay yang berisi metadata, pricingTiers, promos
 * @param {number} runningTimeSeconds - Total running time dalam seconds
 * @returns {Object} Calculated payment details
 */
export const calculateFinalPayment = (relayData, runningTimeSeconds) => {
  const { metadata = {}, pricingTiers = [], promos = [] } = relayData;
  const { selectedPromoId } = metadata;

  // Hitung hourly rate saat relay dimatikan
  const hourlyRate = calculateHourlyRate(pricingTiers);

  // Hitung payment
  return calculateCurrentPayment(
    selectedPromoId,
    promos,
    runningTimeSeconds,
    hourlyRate
  );
};
