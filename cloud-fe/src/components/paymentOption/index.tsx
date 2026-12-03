import { PaymentMethodEnum } from '@/utils/interface'
import { PlayInLocation } from '@shared-types/index'
import React from 'react'

const PaymentOption = ({
  paymentType,
  setPaymentType,
  type,
}: {
  paymentType: PaymentMethodEnum
  setPaymentType: React.Dispatch<React.SetStateAction<PaymentMethodEnum>>
  type: PlayInLocation
}) => {
  return (
    <>
      <p className="text-accent-silver text-sm">bayar pake :</p>
      <div className="flex gap-2">
        <div
          className={`border-accent-silver text-accent-silver cursor-pointer rounded-xl border px-2 py-1 ${paymentType === 'tunai' ? 'bg-purple-500 text-white' : ''}`}
          onClick={() => setPaymentType('tunai')}
        >
          <span className="text-xs font-semibold">Tunai</span>
        </div>
        <div
          className={`border-accent-silver text-accent-silver cursor-pointer rounded-xl border px-2 py-1 ${paymentType === 'qris' ? 'bg-purple-500 text-white' : ''}`}
          onClick={() => setPaymentType('qris')}
        >
          <span className="text-xs font-semibold">QRIS</span>
        </div>
        {type !== 'ps' && (
          <div
            className={`border-accent-silver text-accent-silver cursor-pointer rounded-xl border px-2 py-1 ${paymentType === 'bb' ? 'bg-purple-500 text-white' : ''}`}
            onClick={() => setPaymentType('bb')}
          >
            <span className="text-xs font-semibold">BB</span>
          </div>
        )}
      </div>
    </>
  )
}

export default PaymentOption
