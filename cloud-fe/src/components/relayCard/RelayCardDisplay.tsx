import { formatTime } from '@/utils/formatTime'

interface RelayCardDisplayProps {
  status: 'on' | 'off'
  runningTimeSeconds: number
  hourlyRate: number
  remainingTimeSeconds: number
  currentPayment: number
}

const RelayCardDisplay = ({
  status,
  runningTimeSeconds,
  hourlyRate,
  remainingTimeSeconds,
  currentPayment,
}: RelayCardDisplayProps) => {
  return (
    <>
      <p
        className={`mb-3 text-sm font-bold ${status === 'on' ? 'text-green-400' : 'text-red-400'}`}
      >
        Status: {status === 'on' ? 'Aktif' : 'Non-aktif'}
      </p>

      <div className="mb-4 space-y-1 text-sm text-gray-300">
        <p>
          Waktu Berjalan:{' '}
          <span className="font-medium">{formatTime(runningTimeSeconds)}</span>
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
  )
}

export default RelayCardDisplay
