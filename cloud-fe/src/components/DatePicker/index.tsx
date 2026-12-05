import { useEffect, useMemo, useState } from 'react'
import { WheelColumn } from './WheelColumn'

const months = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

interface DatePickerProps {
  value: Date
  onCancel: () => void
  onConfirm: (date: Date) => void
}

export default function DatePicker({
  value,
  onCancel,
  onConfirm,
}: DatePickerProps) {
  // state sementara (tidak langsung update parent)
  const [year, setYear] = useState(value.getFullYear())
  const [month, setMonth] = useState(value.getMonth())
  const [day, setDay] = useState(value.getDate())

  // reset saat modal dibuka / value berubah
  useEffect(() => {
    setYear(value.getFullYear())
    setMonth(value.getMonth())
    setDay(value.getDate())
  }, [value])

  const years = useMemo(
    () =>
      Array.from({ length: 101 }, (_, i) => {
        const y = 1950 + i
        return { value: y, label: y }
      }),
    []
  )

  const monthItems = months.map((m, i) => ({
    value: i,
    label: m,
  }))

  const dayItems = useMemo(() => {
    const total = new Date(year, month + 1, 0).getDate()
    return Array.from({ length: total }, (_, i) => ({
      value: i + 1,
      label: i + 1,
    }))
  }, [year, month])

  // koreksi kalau ganti bulan/tahun dan hari overflow
  useEffect(() => {
    if (day > dayItems.length) {
      setDay(dayItems.length)
    }
  }, [dayItems.length])

  const handleConfirm = () => {
    onConfirm(new Date(year, month, day))
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pilih tanggal"
      className="bg-secondary-dark w-full max-w-sm overflow-hidden rounded-2xl border border-cyan-800/50 shadow-2xl shadow-cyan-950/40"
    >
      <div className="bg-primary-dark/70 relative flex justify-center px-2">
        <div className="pointer-events-none absolute top-1/2 right-2 left-2 h-9 -translate-y-1/2 rounded-lg border border-cyan-400/20 bg-cyan-400/10" />

        <WheelColumn items={dayItems} value={day} onChange={setDay} />
        <WheelColumn items={monthItems} value={month} onChange={setMonth} />
        <WheelColumn items={years} value={year} onChange={setYear} />
      </div>
      <div className="flex items-center justify-between border-t border-cyan-950/70 px-4 py-3">
        <button
          type="button"
          onClick={onCancel}
          className="w-20 rounded-lg px-3 py-2 text-sm font-medium text-gray-300 transition hover:bg-cyan-950/50 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-400"
        >
          Batal
        </button>
        <span className="text-accent-silver text-sm font-semibold">
          Pilih tanggal
        </span>
        <button
          type="button"
          onClick={handleConfirm}
          className="w-20 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-200"
        >
          Pilih
        </button>
      </div>
    </div>
  )
}
