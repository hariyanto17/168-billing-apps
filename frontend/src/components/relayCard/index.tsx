'use client'

import { firestoreDb } from '@/config/firebase'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { RootState } from '@/lib/redux/store'
import { addDoc, collection, doc, getDoc, updateDoc } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import ActionButtons from './ActionButtons'
import {
  PaymentOptionType,
  PSRelayCardProps,
  UpdateSplitRowAmount,
  UpdateSplitRowMethod,
} from './interfce'
import PaymentForm from './paymentForm'
import PaymentOption from './paymentOption'
import RelayCardDisplay from './RelayCardDisplay'
import TimerOption from './timerOption'
import { PaymentMethodEnum } from '@/utils/interface'
import Input from '../input'

const PSRelayCard = ({
  tableData,
  socket,
  isConnected,
  promos,
}: PSRelayCardProps) => {
  const { name, pricingTiers, type, id, switch: relaySwitch } = tableData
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
  const [isSplitPayment, setIsSplitPayment] = useState(false)
  const [splitPayments, setSplitPayments] = useState<
    { amount: string; method: 'tunai' | 'qris' | 'bb' }[]
  >([{ amount: '', method: 'tunai' }])

  const key = `relay${relaySwitch}Update`

  useEffect(() => {
    if (!socket) return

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

      // Handle pending payment dari state utama
      if (data.pendingPayment && data.pendingPayment.tableId === id) {
        setPendingTransaction({
          id: data.pendingPayment.transactionId,
          amount: data.pendingPayment.amount,
          customerName: data.pendingPayment.customerName,
        })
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
    if (socket && isConnected) {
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

    if (isSplitPayment) {
      const totalSplit = splitPayments.reduce(
        (acc, curr) => acc + (Number(curr.amount) || 0),
        0
      )

      if (totalSplit !== pendingTransaction.amount) {
        return showErrorAlert(
          `Total pembayaran tidak sesuai. Selisih: Rp ${(
            pendingTransaction.amount - totalSplit
          ).toLocaleString('id-ID')}`
        )
      }

      try {
        const txRef = doc(firestoreDb, 'transactions', pendingTransaction.id)
        const txSnap = await getDoc(txRef)

        if (txSnap.exists()) {
          const originalData = txSnap.data()

          // Helper to safely get milliseconds
          const getMillis = (val: any) => {
            if (val && typeof val.toMillis === 'function') return val.toMillis()
            if (val && typeof val.toDate === 'function')
              return val.toDate().getTime()
            if (val instanceof Date) return val.getTime()
            if (typeof val === 'number') return val
            return 0
          }

          const startMillis = getMillis(originalData.startTime)
          const endMillis = getMillis(originalData.endTime)
          const totalDuration = endMillis - startMillis
          let currentStartMillis = startMillis

          for (let i = 0; i < splitPayments.length; i++) {
            const split = splitPayments[i]
            const splitAmount = Number(split.amount)
            // Hitung durasi proporsional berdasarkan nominal bayar
            const ratio = splitAmount / pendingTransaction.amount
            const splitDuration = Math.round(totalDuration * ratio)
            const splitEndMillis = currentStartMillis + splitDuration

            const newStartTime = new Date(currentStartMillis)
            const newEndTime = new Date(splitEndMillis)

            if (i === 0) {
              // Update transaksi asli untuk split pertama
              await updateDoc(txRef, {
                totalAmount: splitAmount,
                paymentType: split.method,
                startTime: newStartTime,
                endTime: newEndTime,
                note: 'Split payment (1)',
              })
            } else {
              // Buat transaksi baru untuk split berikutnya
              await addDoc(collection(firestoreDb, 'transactions'), {
                ...originalData,
                totalAmount: splitAmount,
                paymentType: split.method,
                startTime: newStartTime,
                endTime: newEndTime,
                note: `Split payment (${i + 1})`,
                relatedTransactionId: pendingTransaction.id,
              })
            }
            currentStartMillis = splitEndMillis
          }
        }

        socket?.emit('resolve_payment', { relay: relaySwitch })
        setCustomerName('')
        setPaymentOption('now')
        setIsSplitPayment(false)
        setSplitPayments([{ amount: '', method: 'tunai' }])
      } catch (error) {
        console.error('Error updating payment:', error)
        showErrorAlert('Gagal menyimpan pembayaran split.')
      }
      return
    }

    try {
      const txRef = doc(firestoreDb, 'transactions', pendingTransaction.id)
      await updateDoc(txRef, {
        paymentType: paymentMethod,
      })
      socket?.emit('resolve_payment', { relay: relaySwitch })
      setCustomerName('')
      setPaymentOption('now')
    } catch (error) {
      console.error('Error updating payment:', error)
      showErrorAlert('Gagal menyimpan pembayaran.')
    }
  }

  const handleTransfer = () => {
    if (!targetRelay) {
      return showErrorAlert('Pilih meja tujuan.')
    }

    if (socket && isConnected) {
      socket.emit('transfer_relay', {
        fromRelay: relaySwitch,
        toRelay: Number(targetRelay),
      })
      setIsTransferring(false)
      setTargetRelay('')
    } else {
      showWarningAlert('Koneksi ke server terputus.')
    }
  }

  const addSplitRow = () => {
    setSplitPayments([...splitPayments, { amount: '', method: 'tunai' }])
  }

  const removeSplitRow = (index: number) => {
    const newSplits = [...splitPayments]
    newSplits.splice(index, 1)
    setSplitPayments(newSplits)
  }

  const updateSplitRow = ({
    index,
    field,
    value,
  }: UpdateSplitRowAmount | UpdateSplitRowMethod) => {
    const newSplits = [...splitPayments]
    if (field === 'amount') {
      newSplits[index].amount = value
    } else {
      newSplits[index].method = value as 'tunai' | 'qris' | 'bb'
    }
    setSplitPayments(newSplits)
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

              <div className="mb-2 flex gap-2">
                <button
                  onClick={() => setIsSplitPayment(false)}
                  className={`flex-1 rounded p-1 text-xs ${!isSplitPayment ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300'}`}
                >
                  Full Payment
                </button>
                <button
                  onClick={() => {
                    setIsSplitPayment(true)
                    if (
                      splitPayments.length === 1 &&
                      splitPayments[0].amount === ''
                    ) {
                      setSplitPayments([
                        {
                          amount: pendingTransaction.amount.toString(),
                          method: 'tunai',
                        },
                      ])
                    }
                  }}
                  className={`flex-1 rounded p-1 text-xs ${isSplitPayment ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300'}`}
                >
                  Split Payment
                </button>
              </div>

              {isSplitPayment ? (
                <div className="mb-2 flex flex-col gap-2">
                  {splitPayments.map((split, idx) => (
                    <div key={idx} className="flex flex-col gap-1">
                      <Input
                        type="number"
                        placeholder="Rp"
                        value={split.amount}
                        onChange={(e) =>
                          updateSplitRow({
                            index: idx,
                            field: 'amount',
                            value: e.target.value,
                          })
                        }
                      />
                      <PaymentOption
                        paymentMethod={split.method}
                        setPaymentMethod={(val: PaymentMethodEnum) =>
                          updateSplitRow({
                            index: idx,
                            field: 'method',
                            value: val,
                          })
                        }
                        type={type}
                      />
                      {splitPayments.length > 1 && (
                        <button
                          onClick={() => removeSplitRow(idx)}
                          className="px-1 text-red-400 hover:text-red-300"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="flex justify-between text-xs">
                    <button
                      onClick={addSplitRow}
                      className="text-blue-400 hover:text-blue-300"
                    >
                      + Tambah
                    </button>
                    <span
                      className={
                        splitPayments.reduce(
                          (a, b) => a + (Number(b.amount) || 0),
                          0
                        ) === pendingTransaction.amount
                          ? 'text-green-400'
                          : 'text-red-400'
                      }
                    >
                      Total: Rp{' '}
                      {splitPayments
                        .reduce((a, b) => a + (Number(b.amount) || 0), 0)
                        .toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              ) : (
                <PaymentOption
                  paymentMethod={paymentMethod}
                  setPaymentMethod={setPaymentMethod}
                  type={type}
                />
              )}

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

export default PSRelayCard
