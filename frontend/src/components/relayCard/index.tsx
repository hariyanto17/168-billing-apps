'use client'

import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import ActionButtons from './ActionButtons'
import { PaymentOptionType, RelayCardProps } from './interfce'
import PaymentForm from './paymentForm'
import RelayCardDisplay from './RelayCardDisplay'

const RelayCard = ({
  tableData,
  socket,
  isConnected,
  promos,
}: RelayCardProps) => {
  const { name, pricingTiers, type, id, switch: relaySwitch } = tableData
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const { showErrorAlert, showWarningAlert } = useAppDispatch()

  const [customerName, setCustomerName] = useState('')
  const [runningTimeSeconds, setRunningTimeSeconds] = useState(0)
  const [remainingTimeSeconds, setRemainingTimeSeconds] = useState(0)
  const [showPaymentForm, setShowPaymentForm] = useState(false)
  const [isAddingTime, setIsAddingTime] = useState(false)
  const [isTransferring, setIsTransferring] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<'tunai' | 'qris' | 'bb'>(
    'tunai'
  )
  const [paymentOption, setPaymentOption] = useState<PaymentOptionType>('now')
  const [selectedPromoId, setSelectedPromoId] = useState<string | null>(null)
  const [selectedDuration, setSelectedDuration] = useState<number | 'open'>(0)
  const [targetRelay, setTargetRelay] = useState<number | ''>('')
  const [status, setStatus] = useState<'off' | 'on'>('off')
  const [hourlyRate, setHourlyRate] = useState(0)
  const [currentPayment, setCurrentPayment] = useState(0)
  const [hasRequestedInitialState, setHasRequestedInitialState] =
    useState(false)

  useEffect(() => {
    if (!socket) {
      return
    }

    const key = `relay${relaySwitch}Update`

    // Add universal wildcard listener for debugging
    const handleAllEvents = (event: any, ...args: any[]) => {
      if (
        typeof event === 'string' &&
        event.includes('relay') &&
        event.includes('Update')
      ) {
        // wildcard listener ready
      }
    }

    socket.onAny(handleAllEvents)

    const handleSocketData = (data: any) => {
      if (data.on && data.metadata && data.metadata.transactionType !== type) {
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
      socket.offAny(handleAllEvents)
    }
  }, [socket, relaySwitch, type])

  // Request initial state setelah listeners siap
  useEffect(() => {
    if (!socket || !isConnected || hasRequestedInitialState) return

    // Hanya request dari relay pertama saja untuk avoid multiple requests
    if (relaySwitch === 1) {
      socket.emit('request_initial_state')
      setHasRequestedInitialState(true)
    }
  }, [socket, isConnected, relaySwitch, hasRequestedInitialState])

  const emitSocketEvent = (
    targetStatus: boolean,
    duration: number,
    isExtension = false
  ) => {
    if (!socket) {
      showWarningAlert('Socket belum diinisialisasi. Silakan refresh halaman.')
      return
    }

    if (!isConnected) {
      showWarningAlert('Koneksi ke server terputus. Menunggu reconnect...')
      return
    }

    const data = {
      customerName,
      relay: relaySwitch,
      on: targetStatus,
      duration: duration,
      paymentType: paymentMethod,
      transactionType: type,
      createBy: user.name,
      paymentOption,
      pricingTiers,
      promos,
      selectedPromoId,
      tableId: id,
      isExtension,
      previousTransactionId: undefined,
      location: type, // Add location field for routing (vip1, vip2, PS)
    }

    socket.emit('control_relay', data)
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

  const handleTransfer = () => {
    if (!targetRelay) {
      return showErrorAlert('Pilih meja tujuan.')
    }

    console.log('targetRelay', socket, isConnected)

    if (!socket) {
      showWarningAlert('Socket belum diinisialisasi. Silakan refresh halaman.')
      return
    }

    if (!isConnected) {
      showWarningAlert('Koneksi ke server terputus. Menunggu reconnect...')
      return
    }

    socket.emit('transfer_relay', {
      fromRelay: relaySwitch,
      toRelay: Number(targetRelay),
    })
    setIsTransferring(false)
    setTargetRelay('')
  }

  return (
    <div className="card flex flex-col justify-between rounded-lg p-4 shadow-md transition-all duration-300 hover:shadow-xl">
      <div>
        <h3 className="mb-2 text-xl font-semibold text-white"> {name}</h3>

        {!showPaymentForm && (
          <>
            <RelayCardDisplay
              status={status}
              runningTimeSeconds={runningTimeSeconds}
              hourlyRate={hourlyRate}
              remainingTimeSeconds={remainingTimeSeconds}
              currentPayment={currentPayment}
            />
          </>
        )}
      </div>

      <div className="mt-auto flex flex-col gap-3">
        {status === 'off' ? (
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
            <ActionButtons
              isAddingTime={isAddingTime}
              setIsAddingTime={setIsAddingTime}
              isTransferring={isTransferring}
              setIsTransferring={setIsTransferring}
              selectedPromoId={selectedPromoId}
              handlePromoChange={handlePromoChange}
              promos={promos}
              selectedDuration={selectedDuration}
              setSelectedDuration={setSelectedDuration}
              setSelectedPromoId={setSelectedPromoId}
              handleAddTime={handleAddTime}
              targetRelay={targetRelay}
              setTargetRelay={setTargetRelay}
              handleTransfer={handleTransfer}
              relayNumber={relaySwitch}
              paymentOption={paymentOption}
              paymentMethod={paymentMethod}
              setPaymentMethod={setPaymentMethod}
              type={type}
              handleTurnOff={handleTurnOff}
            />
          </>
        )}
      </div>
    </div>
  )
}

export default RelayCard
