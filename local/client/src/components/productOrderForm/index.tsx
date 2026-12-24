'use client'

import { useMemo, useState } from 'react'
import {
  LocalProduct,
  useGetProductsQuery,
} from '@/lib/redux/api/productApi'
import Input from '@/components/input'
import { Table } from '@shared-types/index'

type ProductOrderType = 'table' | 'cafe' | 'courier'

interface ProductOrderPayload {
  saleId: string
  items: Array<{ productId: string; quantity: number }>
  totalCents: number
  paymentType: 'tunai' | 'transfer'
  orderType: ProductOrderType
  paymentOption?: 'now' | 'later'
  customerName: string | null
  tableId?: string
}

interface ProductOrderFormProps {
  mode: 'table-cafe' | 'sales'
  isSaving: boolean
  activeTables?: Table[]
  isTablesLoading?: boolean
  tablesError?: boolean
  onSubmit: (payload: ProductOrderPayload) => Promise<void>
}

const formatCurrency = (amount: number) =>
  `Rp ${amount.toLocaleString('id-ID')}`

const choiceButtonClass = (selected: boolean) =>
  `border-accent-silver text-accent-silver flex-1 cursor-pointer rounded-xl border px-2 py-2 text-xs font-semibold sm:text-sm ${
    selected ? 'bg-purple-500 text-white' : 'hover:bg-purple-500/20'
  }`

export default function ProductOrderForm({
  mode,
  isSaving,
  activeTables = [],
  isTablesLoading = false,
  tablesError = false,
  onSubmit,
}: ProductOrderFormProps) {
  const [cart, setCart] = useState<Record<string, number>>({})
  const [paymentType, setPaymentType] = useState<'tunai' | 'transfer'>('tunai')
  const [paymentOption, setPaymentOption] = useState<'now' | 'later'>('now')
  const [orderType, setOrderType] = useState<ProductOrderType>('cafe')
  const [selectedTableId, setSelectedTableId] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [message, setMessage] = useState('')
  const [hasError, setHasError] = useState(false)
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null
  )
  const { data, isLoading, isError, refetch } = useGetProductsQuery(undefined, {
    pollingInterval: 30_000,
  })
  const products = data?.data ?? []
  const categories = useMemo(() => {
    const categoriesById = new Map<string, { id: string; name: string }>()
    products.forEach((product) => {
      categoriesById.set(product.category.id, product.category)
    })
    return [...categoriesById.values()].sort((first, second) =>
      first.name.localeCompare(second.name, 'id')
    )
  }, [products])
  const visibleProducts =
    selectedCategoryId === null
      ? products
      : products.filter((product) => product.category.id === selectedCategoryId)
  const cartItems = useMemo(
    () =>
      products
        .filter((product) => (cart[product.id] ?? 0) > 0)
        .map((product) => ({
          product,
          quantity: cart[product.id],
          lineTotal: Math.round(product.price * 100) * cart[product.id],
        })),
    [cart, products]
  )
  const totalCents = cartItems.reduce((sum, item) => sum + item.lineTotal, 0)
  const isTableOrder = mode === 'table-cafe' || orderType === 'table'
  const selectedTable = activeTables.find(
    (table) => table.id === selectedTableId
  )
  const canSubmitOrder =
    mode === 'table-cafe' ||
    (isTableOrder
      ? Boolean(
          selectedTable &&
            (selectedTable.paymentOption === 'now' ||
              selectedTable.paymentOption === 'later')
        ) &&
        !isTablesLoading &&
        !tablesError
      : customerName.trim().length > 0)
  const effectivePaymentOption =
    mode === 'table-cafe'
      ? undefined
      : isTableOrder && selectedTable?.paymentOption === 'later'
        ? 'later'
        : paymentOption
  const showPaymentChoice =
    mode === 'sales' &&
    (!isTableOrder || selectedTable?.paymentOption === 'now')
  const paysImmediately =
    mode === 'sales' && effectivePaymentOption === 'now'
  const goesToTableBill =
    mode === 'table-cafe' ||
    (isTableOrder && selectedTable?.paymentOption === 'later')
  const goesToProductOpenBill =
    mode === 'sales' &&
    effectivePaymentOption === 'later' &&
    !goesToTableBill

  const changeQuantity = (product: LocalProduct, change: number) => {
    setMessage('')
    setCart((current) => {
      const quantity = Math.max(
        0,
        Math.min(1_000_000, (current[product.id] ?? 0) + change)
      )
      const next = { ...current }
      if (quantity === 0) delete next[product.id]
      else next[product.id] = quantity
      return next
    })
  }

  const submitOrder = async () => {
    if (cartItems.length === 0 || totalCents <= 0 || !canSubmitOrder) return
    setMessage('')
    try {
      await onSubmit({
        saleId: crypto.randomUUID(),
        items: cartItems.map(({ product, quantity }) => ({
          productId: product.id,
          quantity,
        })),
        totalCents,
        paymentType,
        orderType: mode === 'table-cafe' ? 'table' : orderType,
        paymentOption: effectivePaymentOption,
        customerName: isTableOrder
          ? selectedTable?.customerName?.trim() || null
          : customerName.trim(),
        ...(mode === 'sales' && orderType === 'table' && selectedTable
          ? { tableId: selectedTable.id }
          : {}),
      })
      setCart({})
      setHasError(false)
      void refetch()
      setMessage(
        goesToTableBill
          ? 'Pesanan ditambahkan ke tagihan meja.'
          : goesToProductOpenBill
            ? 'Tagihan produk masuk ke Open Bill.'
            : paysImmediately
              ? 'Pembayaran tersimpan. Struk produk sedang diproses.'
              : 'Transaksi tersimpan di Local dan akan disinkronkan ke Cloud.'
      )
    } catch (error) {
      console.error('Product order failed:', error)
      setHasError(true)
      setMessage('Pesanan gagal disimpan. Coba lagi.')
      refetch()
    }
  }

  if (isLoading) {
    return <p className="text-center text-gray-300">Memuat produk lokal...</p>
  }

  if (isError || !data) {
    return (
      <div className="rounded-xl border border-red-400/20 bg-red-400/10 p-5 text-red-200">
        Produk lokal belum tersedia. Pastikan sinkronisasi Cloud selesai.
      </div>
    )
  }

  return (
    <>
      {message && (
        <p
          role="status"
          className={`mb-5 rounded-lg border p-3 ${
            hasError
              ? 'border-red-300/20 bg-red-300/10 text-red-100'
              : 'border-cyan-300/20 bg-cyan-300/10 text-cyan-100'
          }`}
        >
          {message}
        </p>
      )}

      {mode === 'sales' && (
        <div className="mb-5 overflow-x-auto pb-1">
          <div
            role="group"
            aria-label="Filter kategori produk"
            className="flex min-w-max gap-2"
          >
            <button
              type="button"
              aria-pressed={selectedCategoryId === null}
              onClick={() => setSelectedCategoryId(null)}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                selectedCategoryId === null
                  ? 'border-cyan-300 bg-cyan-700 text-white'
                  : 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              Semua
            </button>
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                aria-pressed={selectedCategoryId === category.id}
                onClick={() => setSelectedCategoryId(category.id)}
                className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  selectedCategoryId === category.id
                    ? 'border-cyan-300 bg-cyan-700 text-white'
                    : 'border-white/10 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {category.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section>
          <h2 className="mb-3 text-lg font-semibold text-white">
            Produk tersedia
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visibleProducts.map((product) => (
              <article
                key={product.id}
                className="rounded-xl border border-white/10 bg-slate-900 p-4 shadow-lg"
              >
                <p className="text-xs uppercase tracking-wide text-cyan-200">
                  {product.category.name}
                </p>
                <h3 className="mt-1 font-semibold text-white">{product.name}</h3>
                <p className="mt-1 text-lg font-bold text-emerald-300">
                  {formatCurrency(product.price)}
                </p>
                <p className="mt-1 text-sm text-slate-300">
                  Stok tercatat: {product.stockOnHand}
                </p>
                <button
                  type="button"
                  onClick={() => changeQuantity(product, 1)}
                  className="mt-4 w-full rounded-lg bg-cyan-700 px-3 py-2 font-semibold text-white hover:bg-cyan-600"
                >
                  Tambah
                </button>
              </article>
            ))}
            {visibleProducts.length === 0 && (
              <p className="col-span-full rounded-xl bg-slate-900 p-5 text-slate-300">
                {products.length === 0
                  ? 'Belum ada produk aktif yang tersinkron.'
                  : 'Tidak ada produk pada kategori ini.'}
              </p>
            )}
          </div>
        </section>

        <section className="h-fit rounded-xl border border-white/10 bg-slate-900 p-5 shadow-lg">
          {mode === 'sales' && (
            <div className="mb-5 space-y-3">
              <p className="block text-sm text-slate-300">
                Jenis pesanan
              </p>
              <div role="group" aria-label="Jenis pesanan" className="flex gap-2">
                {([
                  ['table', 'Meja'],
                  ['cafe', 'Cafe'],
                  ['courier', 'Kurir (takeaway)'],
                ] as const).map(([type, label]) => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={orderType === type}
                    onClick={() => {
                      setOrderType(type)
                      setPaymentOption('now')
                    }}
                    className={choiceButtonClass(orderType === type)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {orderType === 'table' ? (
                <>
                  <label
                    htmlFor="product-table"
                    className="block text-sm text-slate-300"
                  >
                    Pilih meja aktif
                  </label>
                  <select
                    id="product-table"
                    value={selectedTableId}
                    onChange={(event) => {
                      const tableId = event.currentTarget.value
                      const table = activeTables.find(
                        (activeTable) => activeTable.id === tableId
                      )
                      setSelectedTableId(tableId)
                      setPaymentOption(
                        table?.paymentOption === 'later' ? 'later' : 'now'
                      )
                    }}
                    disabled={isTablesLoading || tablesError || activeTables.length === 0}
                    className="w-full rounded-lg border border-slate-600 bg-slate-800 p-3 text-white disabled:opacity-50"
                  >
                    <option value="">
                      {isTablesLoading
                        ? 'Memuat meja aktif...'
                        : tablesError
                          ? 'Daftar meja tidak tersedia'
                          : activeTables.length === 0
                            ? 'Tidak ada meja aktif'
                            : 'Pilih meja'}
                    </option>
                    {activeTables.map((table) => (
                      <option key={table.id} value={table.id}>
                        {table.name}
                      </option>
                    ))}
                  </select>
                  {selectedTable && (
                    <Input
                      id="table-customer-name"
                      label="Nama customer meja"
                      value={selectedTable.customerName ?? ''}
                      readOnly
                    />
                  )}
                  {tablesError && (
                    <p role="alert" className="text-sm text-red-200">
                      Gagal memuat meja aktif. Coba muat ulang halaman.
                    </p>
                  )}
                </>
              ) : (
                <Input
                  id="product-customer-name"
                  label="Nama customer"
                  placeholder="Nama customer"
                  value={customerName}
                  onChange={(event) => setCustomerName(event.currentTarget.value)}
                  maxLength={200}
                  required
                />
              )}
            </div>
          )}

          <h2 className="mb-4 text-lg font-semibold text-white">Keranjang</h2>
          <div className="space-y-3">
            {cartItems.map(({ product, quantity, lineTotal }) => (
              <div
                key={product.id}
                className="flex items-center justify-between gap-3 border-b border-white/10 pb-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-white">{product.name}</p>
                  <p className="text-sm text-slate-300">
                    {quantity} × {formatCurrency(product.price)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => changeQuantity(product, -1)}
                    className="h-8 w-8 rounded-md bg-slate-700 text-white"
                    aria-label={`Kurangi ${product.name}`}
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-white">{quantity}</span>
                  <button
                    type="button"
                    disabled={quantity >= 1_000_000}
                    onClick={() => changeQuantity(product, 1)}
                    className="h-8 w-8 rounded-md bg-slate-700 text-white disabled:opacity-40"
                    aria-label={`Tambah ${product.name}`}
                  >
                    +
                  </button>
                  <span className="w-24 text-right text-sm text-slate-200">
                    {formatCurrency(lineTotal / 100)}
                  </span>
                </div>
              </div>
            ))}
            {cartItems.length === 0 && (
              <p className="py-5 text-center text-sm text-slate-400">
                Keranjang masih kosong.
              </p>
            )}
          </div>
          <div className="mt-5 border-t border-white/10 pt-4">
            {mode === 'table-cafe' ||
            (isTableOrder && selectedTable?.paymentOption === 'later') ? (
              <p className="text-sm text-slate-300">
                Pesanan akan digabung dengan Open Bill meja.
              </p>
            ) : null}
            {showPaymentChoice && (
              <div>
                <p className="mb-2 block text-sm text-slate-300">
                  Pembayaran
                </p>
                <div role="group" aria-label="Pembayaran" className="flex gap-2">
                  <button
                    type="button"
                    aria-pressed={paymentOption === 'now'}
                    onClick={() => setPaymentOption('now')}
                    className={choiceButtonClass(paymentOption === 'now')}
                  >
                    Bayar Sekarang
                  </button>
                  <button
                    type="button"
                    aria-pressed={paymentOption === 'later'}
                    onClick={() => setPaymentOption('later')}
                    className={choiceButtonClass(paymentOption === 'later')}
                  >
                    Bayar Nanti
                  </button>
                </div>
                {isTableOrder && paymentOption === 'later' && (
                  <p className="mt-2 text-sm text-slate-300">
                    Tagihan produk akan masuk Open Bill dengan keterangan meja ini.
                  </p>
                )}
                {!isTableOrder && paymentOption === 'later' && (
                  <p className="mt-2 text-sm text-slate-300">
                    Transaksi produk akan masuk ke Open Bill untuk dibayar nanti.
                  </p>
                )}
              </div>
            )}
            {paysImmediately && (
              <div className="mt-4">
                <p className="mb-2 block text-sm text-slate-300">
                  Metode pembayaran
                </p>
                <div
                  role="group"
                  aria-label="Metode pembayaran"
                  className="flex gap-2"
                >
                  <button
                    type="button"
                    aria-pressed={paymentType === 'tunai'}
                    onClick={() => setPaymentType('tunai')}
                    className={choiceButtonClass(paymentType === 'tunai')}
                  >
                    Tunai
                  </button>
                  <button
                    type="button"
                    aria-pressed={paymentType === 'transfer'}
                    onClick={() => setPaymentType('transfer')}
                    className={choiceButtonClass(paymentType === 'transfer')}
                  >
                    Transfer
                  </button>
                </div>
              </div>
            )}
            <div className="mt-4 flex items-center justify-between text-lg font-bold text-white">
              <span>Total</span>
              <span>{formatCurrency(totalCents / 100)}</span>
            </div>
            <button
              type="button"
              onClick={() => void submitOrder()}
              disabled={
                cartItems.length === 0 ||
                totalCents <= 0 ||
                isSaving ||
                !canSubmitOrder
              }
              className="mt-5 w-full rounded-lg bg-emerald-700 px-4 py-3 font-semibold text-white hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSaving
                ? 'Menyimpan...'
                : goesToTableBill
                  ? 'Tambah ke bill meja'
                  : goesToProductOpenBill
                    ? 'Masukkan ke Open Bill'
                    : isTableOrder
                      ? 'Bayar Produk dan Cetak Struk'
                      : 'Selesaikan transaksi'}
            </button>
          </div>
        </section>
      </div>
    </>
  )
}
