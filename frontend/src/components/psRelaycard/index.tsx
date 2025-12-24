'use client'

import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import { formatTime } from '@/utils/formatTime'
import { ProductManagement, Promo } from '@/utils/interface'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Socket } from 'socket.io-client'
import PaymentForm from './paymentForm'
import PaymentOption from './paymentOption'

interface PSRelayCardProps {
  tableData: ProductManagement
  socket: Socket | null
  isConnected: boolean
  promos: Promo[]
}

type PaymentOptionType = 'now' | 'later'

const PSRelayCard = ({
  tableData,
  socket,
  isConnected,
  promos,
}: PSRelayCardProps) => {
  const { name, pricingTiers, type } = tableData
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const { showErrorAlert, showWarningAlert } = useAppDispatch()

  const [customerName, setCustomerName] = useState('')
  const [runningTimeSeconds, setRunningTimeSeconds] = useState(0)
  const [remainingTimeSeconds, setRemainingTimeSeconds] = useState(0)
  const [showPaymentForm, setShowPaymentForm] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<'tunai' | 'qris' | 'bb'>(
    'tunai'
  )
  const [paymentOption, setPaymentOption] = useState<PaymentOptionType>('now')
  const [selectedPromoId, setSelectedPromoId] = useState<string | null>(null)
  const [selectedDuration, setSelectedDuration] = useState<number | 'open'>(0)
  const [status, setStatus] = useState<'off' | 'on'>('off')
  const [hourlyRate, setHourlyRate] = useState(0)
  const [currentPayment, setCurrentPayment] = useState(0)

  const relayNumber = Number(name.split(' ').pop())
  const key = `relay${relayNumber}Update`

  useEffect(() => {
    if (!socket) return

    const handleSocketData = (data: any) => {
      if (data.on && data.metadata.transactionType !== type) {
        return
      }
      setStatus(data.on ? 'on' : 'off')
      setRemainingTimeSeconds(Math.floor(data.remaining / 1000))
      setRunningTimeSeconds(Math.floor(data.running / 1000))
      setHourlyRate(data.hourlyRate || 0)
      setCurrentPayment(data.currentPayment || 0)

      if (data.on && data.metadata && data.metadata.paymentOption === 'later') {
        setPaymentOption('later')
      }
    }

    socket.on(key, handleSocketData)

    return () => {
      socket.off(key, handleSocketData)
    }
  }, [socket, key])

  const emitSocketEvent = (targetStatus: boolean, duration: number) => {

    if (type !== process.env.NEXT_PUBLIC_ABLE_TO_ACCESS) {
      return showWarningAlert(`Anda tidak memiliki akses untuk mengoperasikan ${type}.`)
    }

    if (socket && isConnected) {
      const data = {
        customerName,
        relay: relayNumber,
        on: targetStatus,
        duration,
        paymentType: paymentMethod,
        transactionType: type,
        createBy: user.name,
        tableNumber: relayNumber,
        paymentOption,
        pricingTiers,
        promos,
        selectedPromoId,
      }

      socket.emit('control_relay', data)
    } else {
      showWarningAlert('Koneksi ke server terputus.')
    }
  }

  const handleStartPayNow = () => {
    if (!customerName) {
      return showErrorAlert('Nama customer tidak boleh kosong.')
    }
    if (selectedDuration === 0) {
      return showErrorAlert('Durasi sewa harus dipilih.')
    }

    const BOOT_TIME_MS = 8 * 60 * 1000 // 8 menit untuk booting PlayStation
    const durationInMs =
      selectedDuration === 'open'
        ? Infinity
        : selectedDuration * 3600 * 1000 + (type === 'PS' ? BOOT_TIME_MS : 0)

    setShowPaymentForm(false)
    emitSocketEvent(true, durationInMs)
  }

  const handlePromoChange = (promoId: string) => {
    setSelectedPromoId(promoId)
    if (promoId) {
      const promo = promos.find((p) => p.id === promoId)
      if (promo) {
        setSelectedDuration(promo.totalHour)
      }
    } else {
      setSelectedDuration(0)
    }
  }

  const handleTurnOff = () => {
    emitSocketEvent(false, 0)
  }

  return (
    <div className="card flex flex-col justify-between rounded-lg p-4 shadow-md transition-all duration-300 hover:shadow-xl">
      <div>
        <h3 className="mb-2 text-xl font-semibold text-white"> {name}</h3>

        {!showPaymentForm && (
          <>
            <p
              className={`mb-3 text-sm font-bold ${status === 'on' ? 'text-green-400' : 'text-red-400'}`}
            >
              Status: {status === 'on' ? 'Aktif' : 'Non-aktif'}
            </p>

            <div className="mb-4 space-y-1 text-sm text-gray-300">
              <p>
                Waktu Berjalan:{' '}
                <span className="font-medium">
                  {formatTime(runningTimeSeconds)}
                </span>
              </p>
              <p>Harga Sewa: Rp {hourlyRate.toLocaleString('id-ID')}</p>
              <p>
                Sisa Waktu:{' '}
                <span className="font-medium">
                  {formatTime(remainingTimeSeconds)}
                </span>
              </p>
              <p>
                Pembayaran:{' '}
                <span className="font-medium">
                  Rp {currentPayment.toLocaleString('id-ID')}
                </span>
              </p>
            </div>
          </>
        )}
      </div>

      <div className="mt-auto flex flex-col gap-3">
        {status === 'off' &&
          (showPaymentForm ? (
            <PaymentForm
              customerName={customerName}
              setCustomerName={setCustomerName}
              selectedPromoId={selectedPromoId}
              handlePromoChange={handlePromoChange}
              selectedDuration={selectedDuration}
              setSelectedDuration={setSelectedDuration}
              paymentOption={paymentOption}
              setPaymentOption={setPaymentOption}
              paymentMethod={paymentMethod}
              setPaymentMethod={setPaymentMethod}
              promos={promos}
              handleTurnOn={handleStartPayNow}
              type={type}
            />
          ) : (
            <button
              onClick={() => setShowPaymentForm(true)}
              className="bg-primary-cta text-accent-silver cursor-pointer rounded-xl p-1 font-semibold hover:font-bold"
            >
              Nyalakan
            </button>
          ))}
        {status === 'on' && (
          <>
            {paymentOption === 'later' && (
              <PaymentOption
                paymentMethod={paymentMethod}
                setPaymentMethod={setPaymentMethod}
                type={type}
              />
            )}
            <button
              onClick={handleTurnOff}
              className="bg-primary-cta text-accent-silver cursor-pointer rounded-xl p-1 font-semibold hover:font-bold"
            >
              {paymentOption === 'later' ? 'Matikan & Bayar' : 'Matikan'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

export default PSRelayCard
