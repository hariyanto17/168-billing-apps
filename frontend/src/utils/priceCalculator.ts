import { PlaystationManagement, Promo } from '@/utils/interface'

export const calculateHourlyRate = (
  pricingTiers: PlaystationManagement['pricingTiers'] | undefined
): number => {
  if (!pricingTiers || pricingTiers.length === 0) {
    return 0
  }

  const now = new Date()
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`

  const activeTier = pricingTiers.find(({ from, to }) => {
    // Handle overnight tier (e.g., 18:00 - 02:00)
    if (from > to) {
      return currentTime >= from || currentTime <= to
    }
    // Handle normal tier (e.g., 10:00 - 17:59)
    return currentTime >= from && currentTime <= to
  })

  return activeTier
    ? activeTier.price
    : pricingTiers[pricingTiers.length - 1].price
}

export const calculateCurrentPayment = (
  selectedPromoId: string | null,
  promos: Promo[],
  runningTimeSeconds: number,
  hourlyRate: number
): number => {
  if (selectedPromoId) {
    const promo = promos.find((p) => p.id === selectedPromoId)
    return promo ? promo.price : 0
  }

  const totalMinutes = runningTimeSeconds / 60
  const completedHours = Math.floor(totalMinutes / 60)
  const priceForCompletedHours = completedHours * hourlyRate
  const remainingMinutes = totalMinutes % 60

  let priceForRemainingMinutes = 0
  if (remainingMinutes > 10) {
    const billableBlocks = Math.ceil(remainingMinutes / 10)
    priceForRemainingMinutes = billableBlocks * (hourlyRate / 6)
  }

  const basePayment = priceForCompletedHours + priceForRemainingMinutes
  return Math.ceil(basePayment / 1000) * 1000
}
