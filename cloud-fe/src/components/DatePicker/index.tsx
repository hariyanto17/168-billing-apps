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
    <div className="w-full max-w-sm rounded-xl bg-white shadow-lg">
      <div className="relative flex justify-center bg-gray-100 px-2">
        <div className="pointer-events-none absolute top-1/2 right-0 left-0 h-9 -translate-y-1/2 rounded-lg bg-white shadow" />

        <WheelColumn items={dayItems} value={day} onChange={setDay} />
        <WheelColumn items={monthItems} value={month} onChange={setMonth} />
        <WheelColumn items={years} value={year} onChange={setYear} />
      </div>
      <div className="flex items-center justify-between border-b px-4 py-3">
        <button onClick={onCancel} className="font-medium text-blue-500">
          Cancel
        </button>
        <span className="font-semibold">Select Date</span>
        <button onClick={handleConfirm} className="font-semibold text-blue-500">
          OK
        </button>
      </div>
    </div>
  )
}
