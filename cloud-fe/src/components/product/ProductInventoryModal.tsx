'use client'

import { FormEvent, useState } from 'react'
import {
  Product,
  useAdjustProductStockMutation,
  useGetProductPriceHistoryQuery,
  useGetProductStockHistoryQuery,
} from '@/lib/redux/api/productApi'

interface ProductInventoryModalProps {
  product: Product
  onClose: () => void
  onUpdated: () => void
}

const formatCurrency = (amount: number) =>
  `Rp ${amount.toLocaleString('id-ID')}`

export default function ProductInventoryModal({
  product,
  onClose,
  onUpdated,
}: ProductInventoryModalProps) {
  const [quantityDelta, setQuantityDelta] = useState('')
  const [note, setNote] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [adjustStock, { isLoading }] = useAdjustProductStockMutation()
  const { data: priceHistory } = useGetProductPriceHistoryQuery(product.id)
  const { data: stockHistory } = useGetProductStockHistoryQuery(product.id)

  const submitAdjustment = async (event: FormEvent) => {
    event.preventDefault()
    setErrorMessage('')
    try {
      await adjustStock({
        id: product.id,
        quantityDelta: Number.parseInt(quantityDelta, 10),
        note,
      }).unwrap()
      setQuantityDelta('')
      setNote('')
      onUpdated()
    } catch (error) {
      console.error('Failed to adjust product stock:', error)
      setErrorMessage('Stok gagal diperbarui. Periksa jumlah dan koneksi.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4">
      <div className="my-8 w-full max-w-3xl rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-white">{product.name}</h2>
            <p className="text-sm text-slate-300">
              Saldo stok Cloud: {product.stockOnHand}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-700 px-3 py-2 text-sm text-white hover:bg-slate-600"
          >
            Tutup
          </button>
        </div>

        <form
          onSubmit={submitAdjustment}
          className="mb-6 grid gap-3 md:grid-cols-[1fr_2fr_auto]"
        >
          <input
            type="number"
            value={quantityDelta}
            onChange={(event) => setQuantityDelta(event.target.value)}
            placeholder="Jumlah (+/-)"
            className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-white"
            required
            step="1"
          />
          <input
            type="text"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Alasan / keterangan"
            className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-white"
            maxLength={500}
            required
          />
          <button
            type="submit"
            disabled={isLoading}
            className="rounded-lg bg-cyan-700 px-4 py-2 font-semibold text-white hover:bg-cyan-600 disabled:opacity-50"
          >
            {isLoading ? 'Menyimpan...' : 'Catat stok'}
          </button>
        </form>
        {errorMessage && (
          <p role="alert" className="mb-4 text-sm text-red-300">
            {errorMessage}
          </p>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          <section>
            <h3 className="mb-3 font-semibold text-white">Riwayat harga</h3>
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {(priceHistory?.data ?? []).map((entry) => (
                <article key={entry.id} className="rounded-lg bg-slate-800 p-3 text-sm">
                  <p className="font-medium text-white">
                    {entry.previousPrice === null
                      ? 'Harga awal'
                      : formatCurrency(entry.previousPrice)}
                    {' → '}
                    {formatCurrency(entry.newPrice)}
                  </p>
                  <p className="text-slate-300">
                    {entry.actorName} · {new Date(entry.changedAt).toLocaleString('id-ID')}
                  </p>
                  {entry.reason && <p className="text-slate-400">{entry.reason}</p>}
                </article>
              ))}
              {priceHistory && priceHistory.data.length === 0 && (
                <p className="text-sm text-slate-400">Belum ada riwayat harga.</p>
              )}
            </div>
          </section>
          <section>
            <h3 className="mb-3 font-semibold text-white">Riwayat stok</h3>
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {(stockHistory?.data ?? []).map((entry) => (
                <article key={entry.id} className="rounded-lg bg-slate-800 p-3 text-sm">
                  <p className="font-medium text-white">
                    {entry.quantityDelta > 0 ? '+' : ''}
                    {entry.quantityDelta} · {entry.movementType}
                  </p>
                  <p className="text-slate-300">
                    {entry.actorName} · {new Date(entry.occurredAt).toLocaleString('id-ID')}
                  </p>
                  {entry.note && <p className="text-slate-400">{entry.note}</p>}
                </article>
              ))}
              {stockHistory && stockHistory.data.length === 0 && (
                <p className="text-sm text-slate-400">Belum ada riwayat stok.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
