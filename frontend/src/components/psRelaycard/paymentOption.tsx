import { ProductManagement } from '@/utils/interface'
import React from 'react'

const PaymentOption = ({
  paymentMethod,
  setPaymentMethod,
  type,
}: {
  paymentMethod: 'tunai' | 'qris' | 'bb'
  setPaymentMethod: React.Dispatch<
    React.SetStateAction<'tunai' | 'qris' | 'bb'>
  >
  type: ProductManagement['type']
}) => {
  return (
    <>
      <p className="text-accent-silver text-sm">bayar pake :</p>
      <div className="flex gap-2">
        <div
          className={`border-accent-silver text-accent-silver cursor-pointer rounded-xl border px-2 py-1 ${paymentMethod === 'tunai' ? 'bg-purple-500 text-white' : ''}`}
          onClick={() => setPaymentMethod('tunai')}
        >
          <span className="text-xs font-semibold">Tunai</span>
        </div>
        <div
          className={`border-accent-silver text-accent-silver cursor-pointer rounded-xl border px-2 py-1 ${paymentMethod === 'qris' ? 'bg-purple-500 text-white' : ''}`}
          onClick={() => setPaymentMethod('qris')}
        >
          <span className="text-xs font-semibold">QRIS</span>
        </div>
        {type !== 'PS' && (
          <div
            className={`border-accent-silver text-accent-silver cursor-pointer rounded-xl border px-2 py-1 ${paymentMethod === 'bb' ? 'bg-purple-500 text-white' : ''}`}
            onClick={() => setPaymentMethod('bb')}
          >
            <span className="text-xs font-semibold">BB</span>
          </div>
        )}
      </div>
    </>
  )
}

export default PaymentOption
