import React from 'react'

interface TimerOptionProps {
  selectedDuration: number | 'open'
  setSelectedDuration: React.Dispatch<React.SetStateAction<number | 'open'>>
  selectedPromoId: string | null | undefined
}

const TimerOption = ({
  selectedDuration,
  setSelectedDuration,
  selectedPromoId,
}: TimerOptionProps) => {
  return (
    <select
      value={selectedDuration}
      disabled={!!selectedPromoId}
      onChange={(e) =>
        setSelectedDuration(
          e.target.value === 'open' ? 'open' : Number(e.target.value)
        )
      }
      className="w-full rounded-md border border-gray-500 bg-gray-800 p-2 text-gray-200 focus:border-purple-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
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
  )
}

export default TimerOption
