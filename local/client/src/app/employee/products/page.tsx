'use client'

import ProductOrderForm from '@/components/productOrderForm'
import {
  useCreateProductSaleMutation,
  useCreateTableCafeOrderMutation,
} from '@/lib/redux/api/productApi'
import { useGetTablesQuery } from '@/lib/redux/api/tablesApi'

export default function ProductSalesPage() {
  const [createSale, { isLoading: isSaving }] = useCreateProductSaleMutation()
  const [createTableCafeOrder, { isLoading: isSavingTableOrder }] =
    useCreateTableCafeOrderMutation()
  const {
    data: tablesData,
    isLoading: isLoadingTables,
    isError: tablesError,
  } = useGetTablesQuery(undefined, { pollingInterval: 5_000 })

  const handleSubmit = async ({
    saleId,
    items,
    totalCents,
    paymentType,
    orderType,
    paymentOption,
    customerName,
    tableId,
  }: {
    saleId: string
    items: Array<{ productId: string; quantity: number }>
    totalCents: number
    paymentType: 'tunai' | 'transfer'
    orderType: 'table' | 'cafe' | 'courier'
    paymentOption?: 'now' | 'later'
    customerName: string | null
    tableId?: string
  }) => {
    if (orderType === 'table') {
      if (!tableId) throw new Error('Meja aktif belum dipilih.')
      if (!paymentOption) throw new Error('Pilihan pembayaran meja tidak tersedia.')
      await createTableCafeOrder({
        saleId,
        tableId,
        items,
        paymentOption,
        ...(paymentOption === 'now' ? { paymentType } : {}),
      }).unwrap()
      return
    }
    if (!customerName) throw new Error('Nama customer wajib diisi.')
    await createSale({
      saleId,
      items,
      payments:
        paymentOption === 'now'
          ? [{ paymentType, amount: totalCents / 100 }]
          : [],
      orderType,
      paymentOption: paymentOption ?? 'now',
      customerName,
    }).unwrap()
  }

  return (
    <div className="mx-auto max-w-6xl">
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-white">Penjualan Produk</h1>
        <p className="mt-1 text-slate-300">
          Transaksi tetap bisa dicatat saat Cloud sedang offline.
        </p>
      </header>
      <ProductOrderForm
        mode="sales"
        activeTables={(tablesData?.data ?? []).filter((table) => table.isActive)}
        isTablesLoading={isLoadingTables}
        tablesError={tablesError}
        isSaving={isSaving || isSavingTableOrder}
        onSubmit={handleSubmit}
      />
    </div>
  )
}
