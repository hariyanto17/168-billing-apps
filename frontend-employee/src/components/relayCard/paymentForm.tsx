import {
  PaymentOption as EnumPaymentOption,
  Table,
  PaymentType,
  Promo,
} from '@shared-types/index'
import React from 'react'
import Input from '../input'
import PaymentOption from '../paymentOption'
import TimerOption from './timerOption'

interface PaymentFormProps {
  customerName: string
  promos: Promo[]
  setCustomerName: (name: string) => void
  selectedPromoId: string | null | undefined
  handlePromoChange: (promoId: string) => void
  selectedDuration: number | 'open'
  setSelectedDuration: React.Dispatch<React.SetStateAction<number | 'open'>>
  paymentOption: EnumPaymentOption
  setPaymentOption: React.Dispatch<React.SetStateAction<EnumPaymentOption>>
  paymentType: PaymentType
  setPaymentType: React.Dispatch<React.SetStateAction<PaymentType>>
  handleTurnOn: () => void
  type: Table['type']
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
  paymentType,
  setPaymentType,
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
        className="w-full rounded-md border border-gray-500 bg-gray-800 p-2 text-gray-200 focus:border-purple-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        <option value="">Pilih Promo</option>
        {promos.map((promo) => (
          <option key={promo.id} value={promo.id}>
            {promo.name} ({promo.totalHour} Jam - Rp
            {promo.price.toLocaleString('id-ID')})
          </option>
        ))}
      </select>
      <TimerOption
        selectedDuration={selectedDuration}
        setSelectedDuration={setSelectedDuration}
        selectedPromoId={selectedPromoId}
      />

      <p className="text-accent-silver text-sm">Bayarnya :</p>
      <div className="flex gap-2">
        <div
          className={`border-accent-silver text-accent-silver cursor-pointer rounded-xl border px-2 py-1 ${paymentOption === 'now' ? 'bg-purple-500 text-white' : ''}`}
          onClick={() => {
            setPaymentOption('now')
            setPaymentType('tunai') // Set default payment type to 'tunai' when 'now' is selected
          }}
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
          paymentType={paymentType}
          setPaymentType={setPaymentType}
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
