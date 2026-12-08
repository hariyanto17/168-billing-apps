'use client'

import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import ActionButtons from './ActionButtons'
import { RelayCardProps } from './interfce'
import { getValidTransferTargets } from '@shared-types/table'
import PaymentForm from './paymentForm'
import RelayCardDisplay from './RelayCardDisplay'
import {
  PaymentOption,
  PaymentType,
  ControlRelay,
  RelaySocketData,
} from '@shared-types/index'

const RelayCard = ({
  tableData,
  socket,
  isConnected,
  promos,
  allTables,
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
  const [paymentType, setPaymentType] = useState<PaymentType>('bb')
  const [paymentOption, setPaymentOption] = useState<PaymentOption>('now')
  const [selectedPromoId, setSelectedPromoId] = useState<string | null>(null)
  const [selectedDuration, setSelectedDuration] = useState<number | 'open'>(0)
  const [targetTableId, setTargetTableId] = useState<string | ''>('')
  const [status, setStatus] = useState<'off' | 'on'>('off')
  const [hourlyRate, setHourlyRate] = useState(0)
  const [currentPayment, setCurrentPayment] = useState(0)

  useEffect(() => {
    if (!socket) {
      return
    }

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

    const handleSocketData = (data: RelaySocketData) => {
      setStatus(data.on ? 'on' : 'off')
      setRemainingTimeSeconds(Math.floor((data.remaining || 0) / 1000))
      setRunningTimeSeconds(Math.floor((data.running || 0) / 1000))
      setHourlyRate(data.hourlyRate || 0)
      setCurrentPayment(data.currentPayment || 0)
      setPaymentOption(data.paymentOption || 'now')
    }

    const handleInitialState = (
      state: Record<string, RelaySocketData>
    ) => {
      const currentTableState = state[id]
      if (currentTableState) handleSocketData(currentTableState)
    }

    // Listen for relay errors from server (e.g., missing customerName)
    const handleRelayError = (data: { tableId: string; error: string }) => {
      if (data.tableId === id) {
        showErrorAlert(data.error)
      }
    }

    socket.on(id, handleSocketData)
    socket.on('initial_state', handleInitialState)
    socket.on('relay_error', handleRelayError)

    return () => {
      socket.off(id, handleSocketData)
      socket.off('initial_state', handleInitialState)
      socket.off('relay_error', handleRelayError)
      socket.offAny(handleAllEvents)
    }
  }, [socket, id, type])

  // Request a full snapshot on each connection or reconnect.
  useEffect(() => {
    if (!socket || !isConnected) return

    // Hanya request dari relay pertama saja untuk avoid multiple requests
    if (relaySwitch === 1) {
      socket.emit('request_initial_state')
    }
  }, [socket, isConnected, relaySwitch])

  const emitSocketEvent = (
    targetStatus: boolean,
    duration: number,
    isExtension: boolean = false
  ) => {
    if (!socket) {
      showWarningAlert('Socket belum diinisialisasi. Silakan refresh halaman.')
      return
    }

    if (!isConnected) {
      showWarningAlert('Koneksi ke server terputus. Menunggu reconnect...')
      return
    }

    const data: ControlRelay = {
      on: targetStatus,
      cashierName: user.name,
      customerName,
      relay: relaySwitch,
      duration: duration,
      paymentType,
      location: type,
      paymentOption,
      selectedPromoId,
      tableId: id,
      isExtension,
      promos,
      pricingTiers,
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

    if (paymentOption === 'now' && selectedDuration === 'open') {
      return showErrorAlert('Untuk durasi Open, pilih Bayar Nanti.')
    }

    // add validation here: if PaymentOption is "now", paymentType should not be "bb"
    if (paymentOption === 'now' && paymentType === 'bb') {
      return showErrorAlert('Metode pembayaran harus dipilih untuk Pay Now.')
    }

    const BOOT_TIME_MS = 8 * 60 * 1000 // 8 menit untuk booting PlayStation
    const durationInMs =
      selectedDuration === 'open'
        ? Infinity
        : selectedDuration * 3600 * 1000 + (type === 'ps' ? BOOT_TIME_MS : 0)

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
    if (!targetTableId) {
      return showErrorAlert('Pilih meja tujuan.')
    }
    if (!socket) {
      showWarningAlert('Socket belum diinisialisasi. Silakan refresh halaman.')
      return
    }
    if (!isConnected) {
      showWarningAlert('Koneksi ke server terputus. Menunggu reconnect...')
      return
    }

    socket.emit('transfer_table', {
      fromTableId: id,
      toTableId: targetTableId,
    })
    setIsTransferring(false)
    setTargetTableId('')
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
              paymentType={paymentType}
              setPaymentType={setPaymentType}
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
              targetTableId={targetTableId}
              setTargetTableId={setTargetTableId}
              validTransferTargets={getValidTransferTargets(
                tableData,
                allTables
              )}
              handleTransfer={handleTransfer}
              relayNumber={relaySwitch}
              paymentOption={paymentOption}
              paymentType={paymentType}
              setPaymentType={setPaymentType}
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
