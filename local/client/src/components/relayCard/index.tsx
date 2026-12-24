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
import Modal from '@/components/modal'
import ProductOrderForm from '@/components/productOrderForm'
import { useCreateTableCafeOrderMutation } from '@/lib/redux/api/productApi'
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
  const { name, pricingTiers, id, switch: relaySwitch } = tableData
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
  const [showCafeModal, setShowCafeModal] = useState(false)
  const [createCafeOrder, { isLoading: isSavingCafeOrder }] =
    useCreateTableCafeOrderMutation()
  const isNearTimeout =
    status === 'on' &&
    remainingTimeSeconds > 0 &&
    remainingTimeSeconds <= 10 * 60

  useEffect(() => {
    if (!socket) {
      return
    }

    const handleSocketData = (data: RelaySocketData) => {
      setStatus(data.on ? 'on' : 'off')
      setRemainingTimeSeconds(Math.floor((data.remaining || 0) / 1000))
      setRunningTimeSeconds(Math.floor((data.running || 0) / 1000))
      setHourlyRate(data.hourlyRate || 0)
      setCurrentPayment(data.currentPayment || 0)
      if (data.on) {
        setPaymentOption(data.paymentOption || 'now')
        setShowPaymentForm(false)
      } else if (!showPaymentForm) {
        setPaymentOption(data.paymentOption || 'now')
      }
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
    }
  }, [socket, id, showErrorAlert, showPaymentForm])

  // Request a full snapshot on each connection or reconnect.
  useEffect(() => {
    if (!socket || !isConnected) return

    // Hanya request dari relay pertama saja untuk avoid multiple requests
    if (relaySwitch === 1) {
      socket.emit('request_initial_state')
    }
  }, [socket, isConnected, relaySwitch])

  if (!user) {
    return null
  }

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

    const durationInMs =
      selectedDuration === 'open' ? Infinity : selectedDuration * 3600 * 1000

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

  const handleCafeOrder = async ({
    saleId,
    items,
  }: {
    saleId: string
    items: Array<{ productId: string; quantity: number }>
    totalCents: number
    paymentType: 'tunai' | 'transfer'
  }) => {
    await createCafeOrder({
      saleId,
      tableId: id,
      items,
    }).unwrap()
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
    <div
      className={`card flex flex-col justify-between rounded-lg p-4 shadow-md transition-all duration-300 hover:shadow-xl ${
        isNearTimeout ? 'table-warning-card' : ''
      }`}
    >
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
              paymentOption={paymentOption}
              paymentType={paymentType}
              setPaymentType={setPaymentType}
              handleTurnOff={handleTurnOff}
              handleCafe={() => setShowCafeModal(true)}
            />
          </>
        )}
      </div>
      <Modal
        show={showCafeModal}
        onClose={() => setShowCafeModal(false)}
        extraClasses="max-h-full overflow-y-auto"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">Cafe - {name}</h2>
            <p className="text-sm text-slate-300">
              Pesanan akan ditagihkan bersama bill meja.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCafeModal(false)}
            className="rounded-md bg-slate-700 px-3 py-2 text-sm text-white"
          >
            Tutup
          </button>
        </div>
        {showCafeModal && (
          <ProductOrderForm
            mode="table-cafe"
            isSaving={isSavingCafeOrder}
            onSubmit={handleCafeOrder}
          />
        )}
      </Modal>
    </div>
  )
}

export default RelayCard
