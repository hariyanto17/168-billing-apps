'use client'

import { firestoreDb } from '@/config/firebase'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import { formatTime } from '@/utils/formatTime'
import { ProductManagement, Promo } from '@/utils/interface'
import { doc, updateDoc } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Socket } from 'socket.io-client'
import PaymentForm from './paymentForm'
import PaymentOption from './paymentOption'
import TimerOption from './timerOption'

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
  const { name, pricingTiers, type, id } = tableData
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const { showErrorAlert, showWarningAlert } = useAppDispatch()

  const [customerName, setCustomerName] = useState('')
  const [pendingTransaction, setPendingTransaction] = useState<{
    id: string
    amount: number
    customerName: string
  } | null>(null)
  const [runningTimeSeconds, setRunningTimeSeconds] = useState(0)
  const [remainingTimeSeconds, setRemainingTimeSeconds] = useState(0)
  const [showPaymentForm, setShowPaymentForm] = useState(false)
  const [isAddingTime, setIsAddingTime] = useState(false)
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

      // Handle pending payment dari state utama
      if (data.pendingPayment && data.pendingPayment.tableId === id) {
        setPendingTransaction({
          id: data.pendingPayment.transactionId,
          amount: data.pendingPayment.amount,
          customerName: data.pendingPayment.customerName,
        })
        setPaymentMethod('tunai')
      } else if (!data.pendingPayment) {
        setPendingTransaction(null)
      }
    }

    socket.on(key, handleSocketData)

    return () => {
      socket.off(key, handleSocketData)
    }
  }, [socket, key, id])

  const emitSocketEvent = (
    targetStatus: boolean,
    duration: number,
    isExtension = false
  ) => {
    if (type !== process.env.NEXT_PUBLIC_ABLE_TO_ACCESS) {
      return showWarningAlert(
        `Anda tidak memiliki akses untuk mengoperasikan ${type}.`
      )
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
        tableId: id,
        isExtension,
        previousTransactionId: pendingTransaction?.id,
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

  const handleAddTime = () => {
    if (selectedDuration === 0) {
      return showErrorAlert('Durasi tambahan harus dipilih.')
    }

    const durationInMs =
      selectedDuration === 'open' ? Infinity : selectedDuration * 3600 * 1000

    emitSocketEvent(true, durationInMs, true)
    setIsAddingTime(false)
    setPendingTransaction(null)
    setSelectedDuration(0)
    setSelectedPromoId(null)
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

  const handleCompletePendingPayment = async () => {
    if (!pendingTransaction) return
    try {
      const txRef = doc(firestoreDb, 'transactions', pendingTransaction.id)
      await updateDoc(txRef, {
        paymentType: paymentMethod,
      })
      socket?.emit('resolve_payment', { relay: relayNumber })
      setCustomerName('')
      setPaymentOption('now')
    } catch (error) {
      console.error('Error updating payment:', error)
      showErrorAlert('Gagal menyimpan pembayaran.')
    }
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
        {pendingTransaction ? (
          isAddingTime ? (
            <div className="bg-secondary-dark flex flex-col gap-2 rounded-lg p-3">
              <p className="text-sm font-bold text-white">Tambah Waktu</p>
              <select
                value={selectedPromoId || ''}
                onChange={(e) => handlePromoChange(e.target.value)}
                className="w-full rounded-md border border-gray-500 bg-gray-800 p-2 text-gray-200 focus:border-purple-500 focus:outline-none"
              >
                <option value="">Pilih Promo (Opsional)</option>
                {promos.map((promo) => (
                  <option key={promo.id} value={promo.id}>
                    {promo.name} ({promo.totalHour} Jam - Rp{' '}
                    {promo.price.toLocaleString('id-ID')})
                  </option>
                ))}
              </select>
              <TimerOption
                selectedDuration={selectedDuration}
                setSelectedDuration={setSelectedDuration}
                selectedPromoId={selectedPromoId}
              />
              <div className="flex gap-2">
                <button
                  onClick={handleAddTime}
                  className="flex-1 rounded-xl bg-blue-600 p-2 font-semibold text-white hover:bg-blue-700"
                >
                  Simpan
                </button>
                <button
                  onClick={() => {
                    setIsAddingTime(false)
                    setSelectedDuration(0)
                    setSelectedPromoId(null)
                  }}
                  className="flex-1 rounded-xl bg-gray-600 p-2 font-semibold text-white hover:bg-gray-500"
                >
                  Batal
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-2 rounded bg-gray-700 p-2 text-sm">
                <p className="font-bold text-yellow-400">Menunggu Pembayaran</p>
                <p className="text-gray-300">
                  Customer: {pendingTransaction.customerName}
                </p>
                <p className="font-bold text-white">
                  Rp {pendingTransaction.amount.toLocaleString('id-ID')}
                </p>
              </div>
              <PaymentOption
                paymentMethod={paymentMethod}
                setPaymentMethod={setPaymentMethod}
                type={type}
              />
              <button
                onClick={handleCompletePendingPayment}
                className="cursor-pointer rounded-xl bg-green-600 p-1 font-semibold text-white hover:bg-green-700"
              >
                Simpan Pembayaran
              </button>
              <button
                onClick={() => setIsAddingTime(true)}
                className="cursor-pointer rounded-xl bg-blue-600 p-1 font-semibold text-white hover:bg-blue-700"
              >
                Tambah Waktu
              </button>
            </>
          )
        ) : status === 'off' ? (
          showPaymentForm ? (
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
          )
        ) : (
          <>
            {isAddingTime ? (
              <div className="bg-secondary-dark flex flex-col gap-2 rounded-lg p-3">
                <p className="text-sm font-bold text-white">Tambah Waktu</p>
                <select
                  value={selectedPromoId || ''}
                  onChange={(e) => handlePromoChange(e.target.value)}
                  className="w-full rounded-md border border-gray-500 bg-gray-800 p-2 text-gray-200 focus:border-purple-500 focus:outline-none"
                >
                  <option value="">Pilih Promo (Opsional)</option>
                  {promos.map((promo) => (
                    <option key={promo.id} value={promo.id}>
                      {promo.name} ({promo.totalHour} Jam - Rp{' '}
                      {promo.price.toLocaleString('id-ID')})
                    </option>
                  ))}
                </select>
                <TimerOption
                  selectedDuration={selectedDuration}
                  setSelectedDuration={setSelectedDuration}
                  selectedPromoId={selectedPromoId}
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleAddTime}
                    className="flex-1 rounded-xl bg-blue-600 p-2 font-semibold text-white hover:bg-blue-700"
                  >
                    Simpan
                  </button>
                  <button
                    onClick={() => {
                      setIsAddingTime(false)
                      setSelectedDuration(0)
                      setSelectedPromoId(null)
                    }}
                    className="flex-1 rounded-xl bg-gray-600 p-2 font-semibold text-white hover:bg-gray-500"
                  >
                    Batal
                  </button>
                </div>
              </div>
            ) : (
              <>
                {paymentOption === 'later' && (
                  <PaymentOption
                    paymentMethod={paymentMethod}
                    setPaymentMethod={setPaymentMethod}
                    type={type}
                  />
                )}
                <div className="flex gap-2">
                  <button
                    onClick={() => setIsAddingTime(true)}
                    className="bg-primary-cta text-accent-silver flex-1 cursor-pointer rounded-xl p-1 font-semibold hover:font-bold"
                  >
                    Tambah Waktu
                  </button>
                  <button
                    onClick={handleTurnOff}
                    className="bg-primary-cta text-accent-silver flex-1 cursor-pointer rounded-xl p-1 font-semibold hover:font-bold"
                  >
                    {paymentOption === 'later' ? 'Matikan & Bayar' : 'Matikan'}
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default PSRelayCard
