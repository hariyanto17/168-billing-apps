import { ActionButtonsProps } from './interfce'
import PaymentOption from './paymentOption'
import TimerOption from './timerOption'

const ActionButtons = ({
  isAddingTime,
  isTransferring,
  promos,
  selectedPromoId,
  selectedDuration,
  targetRelay,
  setIsAddingTime,
  setIsTransferring,
  handlePromoChange,
  relayNumber,
  setSelectedDuration,
  setSelectedPromoId,
  paymentOption,
  handleAddTime,
  setTargetRelay,
  handleTransfer,
  paymentMethod,
  type,
  setPaymentMethod,
  handleTurnOff,
}: ActionButtonsProps) => {
  if (isAddingTime) {
    return (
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
    )
  }

  if (isTransferring) {
    return (
      <div className="bg-secondary-dark flex flex-col gap-2 rounded-lg p-3">
        <p className="text-sm font-bold text-white">Pindah Meja</p>
        <select
          value={targetRelay}
          onChange={(e) => setTargetRelay(Number(e.target.value))}
          className="w-full rounded-md border border-gray-500 bg-gray-800 p-2 text-gray-200 focus:border-purple-500 focus:outline-none"
        >
          <option value="">Pilih Meja Tujuan</option>
          {[1, 2, 3, 4, 5, 6, 7, 8]
            .filter((n) => n !== relayNumber)
            .map((n) => (
              <option key={n} value={n}>
                Meja {n}
              </option>
            ))}
        </select>
        <div className="flex gap-2">
          <button
            onClick={handleTransfer}
            className="flex-1 rounded-xl bg-blue-600 p-2 font-semibold text-white hover:bg-blue-700"
          >
            Pindah
          </button>
          <button
            onClick={() => {
              setIsTransferring(false)
              setTargetRelay('')
            }}
            className="flex-1 rounded-xl bg-gray-600 p-2 font-semibold text-white hover:bg-gray-500"
          >
            Batal
          </button>
        </div>
      </div>
    )
  }

  return (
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
      <button
        onClick={() => setIsTransferring(true)}
        className="bg-primary-cta text-accent-silver mt-2 w-full cursor-pointer rounded-xl p-1 font-semibold hover:font-bold"
      >
        Pindah Meja
      </button>
    </>
  )
}

export default ActionButtons
