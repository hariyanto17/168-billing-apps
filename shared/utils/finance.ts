interface ProductSaleLine {
  categoryName?: string | null
  lineTotal: number
}

export const allocateProductPayment = (
  amount: number,
  items: readonly ProductSaleLine[]
) => {
  const { alcoholCents, totalCents } = items.reduce(
    (totals, item) => {
      const lineCents = Number.isFinite(item.lineTotal)
        ? Math.max(0, Math.round(item.lineTotal * 100))
        : 0
      totals.totalCents += lineCents
      if (item.categoryName?.trim().toLowerCase() === 'alcohol') {
        totals.alcoholCents += lineCents
      }
      return totals
    },
    { alcoholCents: 0, totalCents: 0 }
  )
  const paymentCents = Math.round(amount * 100)
  const alcoholPaymentCents =
    totalCents === 0
      ? 0
      : Math.round((paymentCents * alcoholCents) / totalCents)

  return {
    alcohol: alcoholPaymentCents / 100,
    produk: (paymentCents - alcoholPaymentCents) / 100,
  }
}
