import React from 'react'
import Input from '../input'
import { ProductManagement, Promo } from '@/utils/interface'
import PaymentOption from './paymentOption'

interface PaymentFormProps {
  customerName: string
  promos: Promo[]
  setCustomerName: (name: string) => void
  selectedPromoId: string | null | undefined
  handlePromoChange: (promoId: string) => void
  selectedDuration: number | 'open'
  setSelectedDuration: React.Dispatch<React.SetStateAction<number | 'open'>>
  paymentOption: 'now' | 'later'
  setPaymentOption: React.Dispatch<React.SetStateAction<'now' | 'later'>>
  paymentMethod: 'tunai' | 'qris' | 'bb'
  setPaymentMethod: React.Dispatch<
    React.SetStateAction<'tunai' | 'qris' | 'bb'>
  >
  handleTurnOn: () => void
  type: ProductManagement['type']
}

const PaymentForm = ({
  customerName,
  setCustomerName,
  selectedPromoId,
  handlePromoChange,
  selectedDuration,
  setSelectedDuration,
  paymentOption,
  setPaymentOption,
  paymentMethod,
  setPaymentMethod,
  promos,
  handleTurnOn,
  type,
}: PaymentFormProps) => {
  return (
    <>
      <Input
        label="Customer"
        placeholder="Nama customer"
        value={customerName}
        onChange={(e) => setCustomerName(e.target.value)}
      />
      <select
        value={selectedPromoId || ''}
        onChange={(e) => handlePromoChange(e.target.value)}
        className="w-full rounded-md border border-gray-500 p-2 text-gray-200 focus:border-purple-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        <option value="">Pilih Promo</option>
        {promos.map((promo) => (
          <option key={promo.id} value={promo.id}>
            {promo.name} ({promo.totalHour} Jam - Rp
            {promo.price.toLocaleString('id-ID')})
          </option>
        ))}
      </select>
      <select
        value={selectedDuration}
        disabled={!!selectedPromoId}
        onChange={(e) =>
          setSelectedDuration(
            e.target.value === 'open' ? 'open' : Number(e.target.value)
          )
        }
        className="w-full rounded-md border border-gray-500 p-2 text-gray-200 focus:border-purple-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        <option value={0} disabled>
          Pilih Durasi
        </option>
        <option value="open">Open</option>

        {[...Array(4)].map((_, i) => (
          <option key={i + 1} value={i + 1}>
            {i + 1} Jam
          </option>
        ))}
      </select>
      <p className="text-accent-silver text-sm">Bayarnya :</p>
      <div className="flex gap-2">
        <div
          className={`border-accent-silver text-accent-silver cursor-pointer rounded-xl border px-2 py-1 ${paymentOption === 'now' ? 'bg-purple-500 text-white' : ''}`}
          onClick={() => setPaymentOption('now')}
        >
          <span className="text-xs font-semibold">Sekarang</span>
        </div>
        <div
          className={`border-accent-silver text-accent-silver cursor-pointer rounded-xl border px-2 py-1 ${paymentOption === 'later' ? 'bg-purple-500 text-white' : ''}`}
          onClick={() => setPaymentOption('later')}
        >
          <span className="text-xs font-semibold">Nanti</span>
        </div>
      </div>

      {paymentOption === 'now' && (
        <PaymentOption
          paymentMethod={paymentMethod}
          setPaymentMethod={setPaymentMethod}
          type={type}
        />
      )}

      <button
        onClick={handleTurnOn}
        className="bg-primary-cta text-accent-silver mt-2 cursor-pointer rounded-xl p-1 font-semibold hover:font-bold"
      >
        Nyalakan
      </button>
    </>
  )
}

export default PaymentForm
