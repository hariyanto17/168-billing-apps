'use client'

import { firestoreDb, realtimeDb } from '@/config/firebase'
import { useAppDispatch } from '@/hooks/useAppDispatch'
import { tuyaApi } from '@/lib/redux/api/tuyaApi'
import { RootState } from '@/lib/redux/store'
import { ActiveSession, RelayCardProps } from '@/utils/interface'
import {
  ref as rtdbRef,
  remove as rtdbRemove,
  serverTimestamp as rtdbServerTimestamp,
  set as rtdbSet,
} from 'firebase/database'
import {
  Timestamp,
  addDoc,
  collection,
  serverTimestamp as firestoreServerTimestamp,
} from 'firebase/firestore'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import Button from '../button'
import Input from '../input'
import { formatTime } from '@/utils/formatTime'

const RelayCard = ({
  id,
  tableData,
  onPaymentComplete,
  promos,
  activeSession,
}: RelayCardProps) => {
  const { name, pricingTiers, switch: initialSwitch, deviceId } = tableData
  const { currentUser: user } = useSelector((state: RootState) => state.user)
  const { showSuccessAlert, showErrorAlert, showWarningAlert } =
    useAppDispatch()

  // State derived from props or initial values
  const [customerName, setCustomerName] = useState('')
  const [status, setStatus] = useState<'off' | 'on'>('off')
  const [runningTimeSeconds, setRunningTimeSeconds] = useState(0)
  const [remainingTimeSeconds, setRemainingTimeSeconds] = useState(0)
  const [currentPayment, setCurrentPayment] = useState(0)
  const [selectedDuration, setSelectedDuration] = useState<number | 'open'>(0)
  const [selectedPromoId, setSelectedPromoId] = useState<string>('')

  const getHourlyRate = useCallback(() => {
    if (!pricingTiers || pricingTiers.length === 0) {
      return 0 // Return 0 or a default price if no tiers are set
    }

    const now = new Date()
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`

    const activeTier = pricingTiers.find((tier) => {
      const { from, to } = tier
      // Handle overnight tier (e.g., 18:00 - 02:00)
      if (from > to) {
        return currentTime >= from || currentTime <= to
      }
      // Handle normal tier (e.g., 10:00 - 17:59)
      return currentTime >= from && currentTime <= to
    })

    if (activeTier) {
      return activeTier.price
    }

    // Return the price of the last tier as a fallback if no active tier is found
    // This can happen if the current time is outside all defined ranges
    return pricingTiers[pricingTiers.length - 1].price
  }, [pricingTiers])

  const [hourlyRate, setHourlyRate] = useState(getHourlyRate())
  const [paymentOption, setPaymentOption] = useState<'now' | 'later' | null>(
    null
  )
  // Effect to synchronize component state with active session from Firestore
  useEffect(() => {
    if (activeSession) {
      // FIX: Check if startTime exists and is not null before accessing its properties.
      // This handles the case where the onSnapshot listener fires with local data
      // before the server has assigned the serverTimestamp.
      if (!activeSession.startTime) {
        return // Wait for the next snapshot from the server with the actual timestamp
      }
      const nowInSeconds = Math.floor(Date.now() / 1000)
      // Handle both Firestore Timestamp (from old data) and RTDB number (milliseconds)
      const startTimeInSeconds =
        typeof activeSession.startTime === 'number'
          ? Math.floor(activeSession.startTime / 1000)
          : (activeSession.startTime as Timestamp).seconds
      const elapsedSeconds = nowInSeconds - startTimeInSeconds

      setHourlyRate(getHourlyRate()) // Update rate when session is active
      setPaymentOption(activeSession.paymentType)
      setStatus('on')
      setCustomerName(activeSession.customerName)
      setRunningTimeSeconds(elapsedSeconds)

      if (activeSession.durationSeconds === 'open') {
        setRemainingTimeSeconds(Infinity)
      } else {
        setRemainingTimeSeconds(
          Math.max(0, activeSession.durationSeconds - elapsedSeconds)
        )
      }

      // Jika sesi ini menggunakan promo, atur pembayaran sesuai harga promo.
      if (activeSession.promoId && activeSession.promoPrice) {
        setSelectedPromoId(activeSession.promoId)
        setCurrentPayment(activeSession.promoPrice)
      } else if (activeSession.paymentType === 'now') {
        // Untuk 'Bayar Sekarang' tanpa promo, hitung pembayaran di muka.
        // Pastikan durasi bukan 'open' dan merupakan angka.
        if (typeof activeSession.durationSeconds === 'number') {
          const upfrontPayment =
            (activeSession.durationSeconds / 3600) * getHourlyRate()
          setCurrentPayment(upfrontPayment)
        }
      }
    } else {
      // If no active session, reset the state
      setStatus('off')
      setCustomerName('')
      setRunningTimeSeconds(0)
      setRemainingTimeSeconds(0)
      setCurrentPayment(0)
      setSelectedDuration(0)
      setSelectedPromoId('')
    }
    // Only reset payment option if there is no active session
    if (!activeSession) setPaymentOption(null)
  }, [activeSession, getHourlyRate])

  const [showPaymentForm, setShowPaymentForm] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<'tunai' | 'qris'>('tunai')
  const [isProcessingPayment, setIsProcessingPayment] = useState(false)

  const intervalRef = useRef<NodeJS.Timeout | null>(null)
  const [sendTuyaCommand] = tuyaApi.useSendTuyaCommandMutation()

  useEffect(() => {
    if (status === 'on' && remainingTimeSeconds !== 0) {
      intervalRef.current = setInterval(() => {
        setRunningTimeSeconds((prev) => prev + 1)
        setRemainingTimeSeconds((prev) => {
          if (prev <= 1 && prev !== Infinity) {
            if (intervalRef.current) clearInterval(intervalRef.current)
            setStatus('off')
            setShowPaymentForm(true)
            // Send turn off command to Tuya
            sendTuyaCommand({
              deviceId,
              commands: [{ code: `switch_${initialSwitch}`, value: false }],
            }).catch((err) => {
              console.error('Failed to auto turn off device:', err)
              showErrorAlert('Gagal mematikan perangkat secara otomatis. [2]')
            })
            return 0
          }
          return prev === Infinity ? Infinity : prev - 1
        })
      }, 1000)
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
      }
    }
  }, [status, deviceId, initialSwitch, sendTuyaCommand, remainingTimeSeconds])

  useEffect(() => {
    if (
      runningTimeSeconds === 0 &&
      status === 'off' &&
      !showPaymentForm &&
      !selectedPromoId // Jangan reset jika promo baru saja dipilih
    ) {
      // Reset payment only if completely off, not in payment flow, and no promo is selected
      setCurrentPayment(0)
      return
    }

    // Untuk "Bayar Sekarang", harga sudah ditetapkan di awal dan tidak boleh dihitung ulang.
    if (paymentOption === 'now') {
      return
    }

    // Jika promo dipilih, jangan hitung ulang, karena harga sudah final.
    if (selectedPromoId) {
      return
    }

    // Logika perhitungan baru: Harga diperbarui setiap 10 menit.
    if (runningTimeSeconds > 0) {
      // Bulatkan total menit berjalan ke atas ke kelipatan 10 menit berikutnya.
      const totalMinutes = runningTimeSeconds / 60

      // 1. Hitung jam penuh yang telah selesai.
      const completedHours = Math.floor(totalMinutes / 60)
      const priceForCompletedHours = completedHours * hourlyRate

      // 2. Hitung sisa menit setelah jam penuh.
      const remainingMinutes = totalMinutes % 60
      let priceForRemainingMinutes = 0

      // 3. Jika sisa menit > 10 (melewati grace period), hitung biaya tambahannya.
      if (remainingMinutes > 10) {
        // Hitung blok 10 menit yang dapat ditagih dari sisa waktu.
        const billableBlocks = Math.ceil(remainingMinutes / 10)
        priceForRemainingMinutes = billableBlocks * (hourlyRate / 6)
      }
      const basePayment = priceForCompletedHours + priceForRemainingMinutes
      const finalPayment = Math.ceil(basePayment / 1000) * 1000
      setCurrentPayment(finalPayment)
    } else {
      setCurrentPayment(0)
    }
  }, [
    runningTimeSeconds,
    hourlyRate,
    status,
    showPaymentForm,
    paymentOption,
    selectedPromoId,
  ])

  const handleTurnOff = async () => {
    if (!deviceId) {
      showErrorAlert('Device ID tidak ditemukan untuk slot ini.')
      return
    }

    // If it's a "Pay Later" session, turn off the light and show the payment form.
    if (paymentOption === 'later') {
      try {
        await sendTuyaCommand({
          deviceId,
          commands: [{ code: `switch_${initialSwitch}`, value: false }],
        }).unwrap()
        setStatus('off')
        setShowPaymentForm(true) // Show payment form
        if (intervalRef.current) clearInterval(intervalRef.current)
      } catch (err) {
        showErrorAlert('Gagal mematikan perangkat Tuya.')
        console.error(err)
      }
    } else if (paymentOption === 'now') {
      // If it's a "Pay Now" session, just turn off the light and delete the session.
      try {
        await sendTuyaCommand({
          deviceId,
          commands: [{ code: `switch_${initialSwitch}`, value: false }],
        }).unwrap()
        setStatus('off')

        // Delete the active session from Firestore directly
        const sessionRef = rtdbRef(realtimeDb, `activeSessions/${tableData.id}`)
        await rtdbRemove(sessionRef)
        showSuccessAlert(`${name} telah dimatikan.`)
      } catch (err) {
        showErrorAlert('Gagal mematikan perangkat atau menghapus sesi. [1]')
        console.error(err)
      }
    }
  }

  const validateInputs = () => {
    if (!customerName) {
      showWarningAlert('Silakan masukkan nama customer terlebih dahulu.')
      return false
    }
    if (selectedDuration === 0 && !selectedPromoId) {
      showWarningAlert('Silakan pilih durasi untuk menyalakan Lampu.')
      return false
    }
    if (selectedDuration === 'open' && paymentOption === 'now') {
      showWarningAlert('Opsi "Bayar Sekarang" tidak bisa untuk durasi "Open".')
      return false
    }
    return true
  }

  const handleStartPayLater = async () => {
    setPaymentOption('later')
    if (!validateInputs()) return

    try {
      await sendTuyaCommand({
        deviceId,
        commands: [{ code: `switch_${initialSwitch}`, value: true }],
      }).unwrap()

      const sessionRef = rtdbRef(realtimeDb, `activeSessions/${tableData.id}`)
      const durationInSeconds =
        selectedDuration === 'open' ? 'open' : selectedDuration * 3600

      const sessionData: Partial<ActiveSession> = {
        customerName: customerName,
        startTime: rtdbServerTimestamp() as any,
        durationSeconds: durationInSeconds,
        paymentType: 'later',
      }

      if (selectedPromoId) {
        const promo = promos.find((p) => p.id === selectedPromoId)
        sessionData.promoId = selectedPromoId
        sessionData.promoPrice = promo?.price
      }
      await rtdbSet(sessionRef, sessionData)
    } catch (err) {
      showErrorAlert('Gagal menyalakan perangkat Tuya.')
    }
  }

  const handleConfirmPayment = async () => {
    if (!customerName) {
      showErrorAlert('Nama customer tidak boleh kosong.')
      return
    }
    setIsProcessingPayment(true)

    // Untuk 'Bayar Sekarang', kita perlu tahu waktu mulai untuk menghitung endTime.
    const startTimeForTransaction =
      paymentOption === 'now'
        ? new Date() // Waktu saat ini karena sesi baru akan dimulai
        : activeSession?.startTime // Gunakan startTime dari sesi yang sudah berjalan
          ? typeof activeSession.startTime === 'number'
            ? new Date(activeSession.startTime)
            : (activeSession.startTime as Timestamp).toDate()
          : new Date() // Fallback

    try {
      const transactionData = {
        customerName,
        paymentType: paymentMethod,
        transactionType: 'table' as const,
        createBy: user.name,
        totalAmount: currentPayment,
        tableNumber: id,
        startTime: startTimeForTransaction,
        endTime:
          paymentOption === 'now' && typeof selectedDuration === 'number'
            ? // Untuk 'Bayar Sekarang' dengan durasi tetap, endTime sudah pasti.
              new Date(
                startTimeForTransaction.getTime() +
                  selectedDuration * 3600 * 1000
              )
            : activeSession?.durationSeconds !== 'open' &&
                activeSession?.startTime
              ? // Untuk sesi 'Bayar Nanti' dengan durasi tetap (termasuk promo).
                new Date(
                  (typeof activeSession.startTime === 'number'
                    ? activeSession.startTime
                    : (activeSession.startTime as Timestamp).toMillis()) +
                    activeSession.durationSeconds * 1000
                )
              : // Untuk sesi 'open' atau saat perangkat dimatikan manual, endTime adalah sekarang.
                firestoreServerTimestamp(),
        createdAt: firestoreServerTimestamp(),
      }

      const transactionsCollectionRef = collection(firestoreDb, 'transactions')
      await addDoc(transactionsCollectionRef, transactionData)

      // If paying later, delete the session. If paying now, turn on the light.
      if (paymentOption === 'later' || !paymentOption) {
        // !paymentOption is for when turning off a running session
        const sessionRef = rtdbRef(realtimeDb, `activeSessions/${tableData.id}`)
        await rtdbRemove(sessionRef)
      } else if (paymentOption === 'now') {
        await turnOnLightAndCreateSession()
      }

      onPaymentComplete(transactionData)
      showSuccessAlert('Pembayaran meja berhasil disimpan!')

      setShowPaymentForm(false)
      setPaymentMethod('tunai')
    } catch (error) {
      console.error('Error saving table transaction:', error)
      showErrorAlert('Gagal menyimpan transaksi pembayaran meja.')
    } finally {
      setIsProcessingPayment(false)
    }
  }

  const handleStartPayNow = () => {
    setPaymentOption('now')
    if (!validateInputs()) return

    // Jika promo tidak dipilih, hitung pembayaran di muka berdasarkan durasi.
    // Jika promo dipilih, harganya sudah diatur di handlePromoChange.
    if (!selectedPromoId) {
      const upfrontPayment = Number(selectedDuration) * hourlyRate
      setCurrentPayment(upfrontPayment)
    }

    setShowPaymentForm(true)
  }

  const handlePromoChange = (promoId: string) => {
    setSelectedPromoId(promoId)
    if (promoId) {
      const promo = promos.find((p) => p.id === promoId)
      if (promo) {
        setSelectedDuration(promo.totalHour)
        setCurrentPayment(promo.price)
      }
    } else {
      // Reset if "Pilih Promo" is selected
      setSelectedDuration(0)
      setCurrentPayment(0)
    }
  }

  const turnOnLightAndCreateSession = async () => {
    try {
      await sendTuyaCommand({
        deviceId,
        commands: [{ code: `switch_${initialSwitch}`, value: true }],
      }).unwrap()

      const sessionRef = rtdbRef(realtimeDb, `activeSessions/${tableData.id}`)
      const durationInSeconds =
        selectedDuration === 'open' ? 'open' : selectedDuration * 3600

      const sessionData: Partial<ActiveSession> = {
        customerName: customerName,
        startTime: rtdbServerTimestamp() as any,
        durationSeconds: durationInSeconds,
        paymentType: 'now',
      }

      if (selectedPromoId) {
        const promo = promos.find((p) => p.id === selectedPromoId)
        sessionData.promoId = selectedPromoId
        sessionData.promoPrice = promo?.price
      }
      await rtdbSet(sessionRef, sessionData)
    } catch (error) {
      showErrorAlert('Gagal menyalakan lampu setelah pembayaran.')
      console.error('Error turning on light post-payment:', error)
    }
  }

  return (
    <div className="card flex flex-col justify-between rounded-lg p-4 shadow-md transition-all duration-300 hover:shadow-xl">
      <div>
        <h3 className="mb-2 text-xl font-semibold text-white"> {name}</h3>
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
      </div>

      <div className="mt-auto flex flex-col gap-3">
        {showPaymentForm ? (
          <div className="flex flex-col gap-2">
            <label className="text-sm text-gray-300">Tipe Pembayaran:</label>
            <select
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as 'tunai' | 'qris')
              }
              className="w-full rounded-md border border-gray-600 bg-gray-700 p-2 text-gray-200 focus:border-purple-500 focus:outline-none"
            >
              <option value="tunai">Tunai</option>
              <option value="qris">QRIS</option>
            </select>
            <label className="text-sm text-gray-300">Uang Diterima:</label>
            <input
              type="text"
              value={`Rp ${currentPayment.toLocaleString('id-ID')}`}
              readOnly
              className="w-full cursor-not-allowed rounded-md border border-gray-600 bg-gray-700 p-2 text-gray-200"
            />
            <Button
              onClick={handleConfirmPayment}
              disabled={isProcessingPayment}
            >
              {isProcessingPayment ? 'Memproses...' : 'Bayar'}
            </Button>
          </div>
        ) : (
          <>
            {status === 'off' && (
              <>
                <Input
                  label="Customer"
                  placeholder="Nama customer"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
                <select
                  value={selectedPromoId}
                  onChange={(e) => handlePromoChange(e.target.value)}
                  className="w-full rounded-md border border-gray-600 bg-gray-700 p-2 text-gray-200 focus:border-purple-500 focus:outline-none"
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
                      e.target.value === 'open'
                        ? 'open'
                        : Number(e.target.value)
                    )
                  }
                  className="w-full rounded-md border border-gray-600 bg-gray-700 p-2 text-gray-200 focus:border-purple-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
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
                <div className="grid grid-cols-2 gap-2">
                  {selectedDuration !== 'open' && (
                    <button
                      className="text-accent-silver border-accent-silver cursor-pointer rounded-md border p-1.5 text-xs"
                      onClick={handleStartPayNow}
                    >
                      Bayar Sekarang
                    </button>
                  )}
                  <button
                    className="text-accent-silver border-accent-silver cursor-pointer rounded-md border p-1.5 text-xs"
                    onClick={handleStartPayLater}
                  >
                    Bayar Nanti
                  </button>
                </div>
              </>
            )}
            {status === 'on' && (
              <Button onClick={handleTurnOff}>
                {paymentOption === 'later' ? 'Matikan & Bayar' : 'Matikan'}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default RelayCard
