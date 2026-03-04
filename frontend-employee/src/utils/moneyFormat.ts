export const moneyFormat = (val: number) => {
  const numberValue = Number(val) || 0

  return numberValue.toLocaleString('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
}
