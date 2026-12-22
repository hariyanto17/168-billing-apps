'use client'

import { useMemo, useState } from 'react'
import {
  LocalProduct,
  useCreateProductSaleMutation,
  useGetProductsQuery,
} from '@/lib/redux/api/productApi'

const formatCurrency = (amount: number) =>
  `Rp ${amount.toLocaleString('id-ID')}`

export default function ProductSalesPage() {
  const [cart, setCart] = useState<Record<string, number>>({})
  const [paymentType, setPaymentType] = useState<'tunai' | 'transfer'>('tunai')
  const [message, setMessage] = useState('')
  const { data, isLoading, isError, refetch } = useGetProductsQuery(undefined, {
    pollingInterval: 30_000,
  })
  const [createSale, { isLoading: isSaving }] = useCreateProductSaleMutation()
  const products = data?.data ?? []
  const cartItems = useMemo(
    () =>
      products
        .filter((product) => (cart[product.id] ?? 0) > 0)
        .map((product) => ({
          product,
          quantity: cart[product.id],
          lineTotal:
            Math.round(product.price * 100) * cart[product.id],
        })),
    [cart, products]
  )
  const totalCents = cartItems.reduce((sum, item) => sum + item.lineTotal, 0)

  const changeQuantity = (product: LocalProduct, change: number) => {
    setMessage('')
    setCart((current) => {
      const quantity = Math.max(0, Math.min(
        product.stockOnHand,
        (current[product.id] ?? 0) + change
      ))
      const next = { ...current }
      if (quantity === 0) delete next[product.id]
      else next[product.id] = quantity
      return next
    })
  }

  const completeSale = async () => {
    if (cartItems.length === 0 || totalCents <= 0) return
    setMessage('')
    try {
      await createSale({
        saleId: crypto.randomUUID(),
        items: cartItems.map(({ product, quantity }) => ({
          productId: product.id,
          quantity,
        })),
        payments: [{ paymentType, amount: totalCents / 100 }],
      }).unwrap()
      setCart({})
      setMessage('Transaksi tersimpan di Local dan akan disinkronkan ke Cloud.')
    } catch (error) {
      console.error('Product sale failed:', error)
      setMessage('Transaksi gagal. Periksa stok dan coba lagi.')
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
    <div className="mx-auto max-w-6xl">
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-white">Penjualan Produk</h1>
        <p className="mt-1 text-slate-300">
          Transaksi tetap bisa dicatat saat Cloud sedang offline.
        </p>
      </header>

      {message && (
        <p
          role="status"
          className="mb-5 rounded-lg border border-cyan-300/20 bg-cyan-300/10 p-3 text-cyan-100"
        >
          {message}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section>
          <h2 className="mb-3 text-lg font-semibold text-white">Produk tersedia</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((product) => (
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
                  Stok: {product.stockOnHand}
                </p>
                <button
                  type="button"
                  disabled={product.stockOnHand < 1}
                  onClick={() => changeQuantity(product, 1)}
                  className="mt-4 w-full rounded-lg bg-cyan-700 px-3 py-2 font-semibold text-white hover:bg-cyan-600 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {product.stockOnHand < 1 ? 'Stok habis' : 'Tambah'}
                </button>
              </article>
            ))}
            {products.length === 0 && (
              <p className="col-span-full rounded-xl bg-slate-900 p-5 text-slate-300">
                Belum ada produk aktif yang tersinkron.
              </p>
            )}
          </div>
        </section>

        <section className="h-fit rounded-xl border border-white/10 bg-slate-900 p-5 shadow-lg">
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
                    disabled={quantity >= product.stockOnHand}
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
            <label htmlFor="product-payment" className="mb-2 block text-sm text-slate-300">
              Metode pembayaran
            </label>
            <select
              id="product-payment"
              value={paymentType}
              onChange={(event) => {
                const value = event.currentTarget.value
                if (value === 'tunai' || value === 'transfer') setPaymentType(value)
              }}
              className="w-full rounded-lg border border-slate-600 bg-slate-800 p-3 text-white"
            >
              <option value="tunai">Tunai</option>
              <option value="transfer">Transfer</option>
            </select>
            <div className="mt-4 flex items-center justify-between text-lg font-bold text-white">
              <span>Total</span>
              <span>{formatCurrency(totalCents / 100)}</span>
            </div>
            <button
              type="button"
              onClick={completeSale}
              disabled={cartItems.length === 0 || totalCents <= 0 || isSaving}
              className="mt-5 w-full rounded-lg bg-emerald-700 px-4 py-3 font-semibold text-white hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSaving ? 'Menyimpan...' : 'Selesaikan transaksi'}
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
