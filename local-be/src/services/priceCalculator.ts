/**
 * Backend Price Calculator
 * Replicate dari frontend priceCalculator.ts
 * Menghitung hourly rate dan payment berdasarkan waktu running dan promo
 */
import { BUSINESS_TIMEZONE } from "../config/constants";

export interface PricingTier {
  // Support both formats: fromHour/toHour (numbers) or from/to (strings)
  fromHour?: number;
  toHour?: number;
  from?: string;
  to?: string;
  price: number;
  name?: string;
  id?: string;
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

const createBusinessTimeFormatter = (
  timeZone: string
): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

const businessTimeFormatters = new Map<string, Intl.DateTimeFormat>([
  [BUSINESS_TIMEZONE, createBusinessTimeFormatter(BUSINESS_TIMEZONE)],
]);

const getLocalHour = (
  timeMs: number,
  timeZone: string
): { hour: number; minute: number } => {
  let formatter = businessTimeFormatters.get(timeZone);
  if (!formatter) {
    formatter = createBusinessTimeFormatter(timeZone);
    businessTimeFormatters.set(timeZone, formatter);
  }
  const parts = formatter.formatToParts(new Date(timeMs));
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  return {
    hour,
    minute,
  };
};

/**
 * Parse time string like "10:00" to hours as number
 */
const parseTimeString = (timeStr: string): number => {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours + (minutes || 0) / 60;
};

/**
 * Get the hour from a timestamp (local server time)
 */
const getHourInHours = (timeMs: number, timeZone: string): number => {
  const { hour, minute } = getLocalHour(timeMs, timeZone);
  return hour + minute / 60;
};

/**
 * Find the applicable tier for a specific time
 */
const findTierForTime = (pricingTiers: PricingTier[], timeInHours: number): PricingTier | undefined => {
  return pricingTiers.find((tier) => {
    let fromHour: number;
    let toHour: number;

    if (tier.fromHour !== undefined && tier.toHour !== undefined) {
      fromHour = tier.fromHour;
      toHour = tier.toHour;
    } else if (tier.from && tier.to) {
      fromHour = parseTimeString(tier.from);
      toHour = parseTimeString(tier.to);
    } else {
      return false;
    }

    // Handle overnight tier (e.g., 20:00 - 03:00)
    if (fromHour > toHour) {
      // Overnight: e.g., 20:00 to 03:00 means 20:00-24:00 AND 00:00-03:00
      return timeInHours >= fromHour || timeInHours < toHour;
    }
    // Handle normal tier (e.g., 10:00 - 19:00)
    // Use < for upper bound to include times like 19:59 but not 20:00
    return timeInHours >= fromHour && timeInHours < toHour;
  });
};

/**
 * Menghitung hourly rate berdasarkan pricing tiers dan waktu spesifik
 */
export const calculateHourlyRate = (
  pricingTiers: PricingTier[],
  timeMs?: number | Date,
  timeZone = BUSINESS_TIMEZONE
): number => {
  if (!pricingTiers || pricingTiers.length === 0) {
    return 0;
  }

  // Gunakan waktu yang diberikan, atau waktu sekarang jika tidak ada
  let targetTimeMs: number;
  if (timeMs === undefined) {
    targetTimeMs = Date.now();
  } else if (typeof timeMs === 'number') {
    targetTimeMs = timeMs;
  } else if (timeMs instanceof Date) {
    targetTimeMs = timeMs.getTime();
  } else {
    targetTimeMs = Date.now();
  }

  const currentTimeInHours = Number.isFinite(targetTimeMs)
    ? getHourInHours(targetTimeMs, timeZone)
    : Number.NaN;

  const activeTier = findTierForTime(pricingTiers, currentTimeInHours);

  return activeTier
    ? activeTier.price
    : pricingTiers[pricingTiers.length - 1]?.price || 0;
};

/**
 * Calculate price for a time segment that falls within a single tier
 */
const calculateSegmentPrice = (seconds: number, hourlyRate: number): number => {
  const minutes = seconds / 60;
  const completedHours = Math.floor(minutes / 60);
  const priceForCompletedHours = completedHours * hourlyRate;
  const remainingMinutes = minutes % 60;

  let priceForRemainingMinutes = 0;
  if (remainingMinutes > 10) {
    const billableBlocks = Math.ceil(remainingMinutes / 10);
    priceForRemainingMinutes = billableBlocks * (hourlyRate / 6);
  }

  return priceForCompletedHours + priceForRemainingMinutes;
};

/**
 * Calculate the hourly rate for a specific time segment
 */
const getHourlyRateForTime = (
  pricingTiers: PricingTier[],
  timeMs: number,
  timeZone = BUSINESS_TIMEZONE
): number => {
  const tier = findTierForTime(
    pricingTiers,
    getHourInHours(timeMs, timeZone)
  );
  return tier ? tier.price : pricingTiers[pricingTiers.length - 1]?.price || 0;
};

/**
 * Menghitung payment saat relay dimatikan - dengan support multi-tier pricing
 */
export const calculateCurrentPayment = (
  selectedPromoId: string | null,
  promos: Promo[],
  runningTimeSeconds: number,
  hourlyRate: number,
  pricingTiers?: PricingTier[],
  startTimeMs?: number,
  businessTimezone = BUSINESS_TIMEZONE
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

  // Jika ada pricingTiers dan startTime, hitung dengan multi-tier pricing
  // Use start time rate for entire session (not split by hour boundaries)
  if (
    pricingTiers &&
    pricingTiers.length > 0 &&
    startTimeMs !== undefined &&
    Number.isFinite(startTimeMs)
  ) {
    // Get the hourly rate based on START TIME only (not time segments)
    const startTimeRate = calculateHourlyRate(
      pricingTiers,
      startTimeMs,
      businessTimezone
    );

    // Calculate total price using the start time rate for entire duration
    const totalMinutes = runningTimeSeconds / 60;
    const completedHours = Math.floor(totalMinutes / 60);
    const priceForCompletedHours = completedHours * startTimeRate;
    const remainingMinutes = totalMinutes % 60;

    let priceForRemainingMinutes = 0;
    if (remainingMinutes > 10) {
      const billableBlocks = Math.ceil(remainingMinutes / 10);
      priceForRemainingMinutes = billableBlocks * (startTimeRate / 6);
    }

    const basePayment = priceForCompletedHours + priceForRemainingMinutes;
    const amount = Math.ceil(basePayment / 1000) * 1000;

    return {
      amount,
      pricingType: "hourly",
      hourlyRate: startTimeRate,
    };
  }

  // Fallback to original single-rate calculation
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
  const pricingTiers = relayData.pricingTiers || [];
  const promos = relayData.promos || [];
  const startTime = relayData.startTime;
  const businessTimezone =
    relayData.billingRuleSnapshot?.businessTimezone ?? BUSINESS_TIMEZONE;

  // Get promoId from selectedPromoId (from frontend) or promoId property
  const selectedPromoId = (relayData as any).selectedPromoId || relayData.promoId || null;

  // Hitung hourly rate berdasarkan waktu saat relay dinyalakan (startTime)
  const hourlyRate = calculateHourlyRate(pricingTiers, startTime);

  // Get startTime as timestamp
  let startTimeMs: number | undefined;
  if (startTime) {
    if (typeof startTime === 'number') {
      startTimeMs = startTime;
    } else if (startTime instanceof Date) {
      startTimeMs = startTime.getTime();
    } else if (typeof startTime === 'string') {
      startTimeMs = Date.parse(startTime);
    }
  }

  // Hitung payment dengan multi-tier support
  return calculateCurrentPayment(
    selectedPromoId,
    promos,
    runningTimeSeconds,
    hourlyRate,
    pricingTiers,
    startTimeMs,
    businessTimezone
  );
};
