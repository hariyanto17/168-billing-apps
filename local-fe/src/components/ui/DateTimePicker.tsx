'use client'

import { createPortal } from 'react-dom'
import { useEffect, useId, useRef, useState } from 'react'

export type DateTimePickerMode = 'date' | 'month' | 'time' | 'datetime'

interface DateTimePickerProps {
  mode?: DateTimePickerMode
  value?: string | null
  onChange: (value: string | null) => void
  label?: string
  placeholder?: string
  error?: string
  disabled?: boolean
  required?: boolean
  minDate?: Date
  maxDate?: Date
  className?: string
}

const MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

const pad = (value: number) => String(value).padStart(2, '0')

const parseValue = (value: string, mode: DateTimePickerMode) => {
  if (mode === 'time') return null

  if (mode === 'date' || mode === 'month') {
    const [year, month, day = '1'] = value.split(/[-T]/)
    const yearNumber = Number(year)
    const monthNumber = Number(month)
    const dayNumber = Number(day)
    if (
      !Number.isInteger(yearNumber) ||
      !Number.isInteger(monthNumber) ||
      !Number.isInteger(dayNumber) ||
      monthNumber < 1 ||
      monthNumber > 12 ||
      dayNumber < 1 ||
      dayNumber > 31
    ) {
      return null
    }

    const parsed = new Date(yearNumber, monthNumber - 1, dayNumber)
    if (
      parsed.getFullYear() !== yearNumber ||
      parsed.getMonth() !== monthNumber - 1 ||
      parsed.getDate() !== dayNumber
    ) {
      return null
    }
    return parsed
  }

  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const formatDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

const DateTimePicker = ({
  mode = 'datetime',
  value,
  onChange,
  label,
  placeholder,
  error,
  disabled = false,
  required = false,
  minDate,
  maxDate,
  className = '',
}: DateTimePickerProps) => {
  const id = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0 })
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear())
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth())
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  const [selectedHours, setSelectedHours] = useState(12)
  const [selectedMinutes, setSelectedMinutes] = useState(0)

  useEffect(() => {
    if (!value) {
      setSelectedDate(null)
      setSelectedHours(12)
      setSelectedMinutes(0)
      return
    }

    if (mode === 'time') {
      const [hours, minutes] = value.split(':').map(Number)
      if (Number.isInteger(hours) && hours >= 0 && hours < 24) {
        setSelectedHours(hours)
      }
      if (Number.isInteger(minutes) && minutes >= 0 && minutes < 60) {
        setSelectedMinutes(minutes)
      }
      return
    }

    const parsed = parseValue(value, mode)
    if (!parsed) return

    setSelectedDate(parsed)
    setCurrentYear(parsed.getFullYear())
    setCurrentMonth(parsed.getMonth())
    if (mode === 'datetime') {
      setSelectedHours(parsed.getHours())
      setSelectedMinutes(parsed.getMinutes())
    }
  }, [value, mode, isOpen])

  const updatePosition = () => {
    if (!triggerRef.current) return

    const rect = triggerRef.current.getBoundingClientRect()
    const maxWidth = mode === 'datetime' ? 480 : 320
    const width = Math.min(maxWidth, window.innerWidth - 32)
    const height = mode === 'datetime' ? 430 : 370
    const left = Math.max(
      16,
      Math.min(rect.left, window.innerWidth - width - 16)
    )
    const below = rect.bottom + 8
    const top =
      below + height <= window.innerHeight - 16
        ? below
        : Math.max(16, rect.top - height - 8)

    setPosition({ top, left, width })
  }

  useEffect(() => {
    if (!isOpen) return

    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)

    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [isOpen, mode])

  useEffect(() => {
    if (!isOpen) return

    const handleOutsidePointer = (event: PointerEvent) => {
      const target = event.target
      if (
        target instanceof Node &&
        !popoverRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        setIsOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handleOutsidePointer)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate()
  const firstWeekday = new Date(currentYear, currentMonth, 1).getDay()

  const changePeriod = (direction: -1 | 1) => {
    if (mode === 'month') {
      setCurrentYear((year) => year + direction)
      return
    }

    const date = new Date(currentYear, currentMonth + direction, 1)
    setCurrentYear(date.getFullYear())
    setCurrentMonth(date.getMonth())
  }

  const isDateDisabled = (day: number) => {
    const date = new Date(currentYear, currentMonth, day)
    const minimum = minDate
      ? new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate())
      : undefined
    const maximum = maxDate
      ? new Date(maxDate.getFullYear(), maxDate.getMonth(), maxDate.getDate())
      : undefined

    return Boolean((minimum && date < minimum) || (maximum && date > maximum))
  }

  const isMonthDisabled = (month: number) => {
    const monthStart = new Date(currentYear, month, 1)
    const monthEnd = new Date(currentYear, month + 1, 0)
    const minimumMonth = minDate
      ? new Date(minDate.getFullYear(), minDate.getMonth(), 1)
      : undefined
    const maximumMonth = maxDate
      ? new Date(maxDate.getFullYear(), maxDate.getMonth(), 1)
      : undefined

    return Boolean(
      (minimumMonth && monthEnd < minimumMonth) ||
        (maximumMonth && monthStart > maximumMonth)
    )
  }

  const handleConfirm = () => {
    if (mode === 'time') {
      onChange(`${pad(selectedHours)}:${pad(selectedMinutes)}`)
    } else if (mode === 'month') {
      onChange(
        selectedDate
          ? `${selectedDate.getFullYear()}-${pad(selectedDate.getMonth() + 1)}`
          : null
      )
    } else if (!selectedDate) {
      onChange(null)
    } else if (mode === 'date') {
      onChange(formatDate(selectedDate))
    } else {
      onChange(
        `${formatDate(selectedDate)}T${pad(selectedHours)}:${pad(selectedMinutes)}`
      )
    }

    setIsOpen(false)
    triggerRef.current?.focus()
  }

  const displayValue = () => {
    if (!value) {
      return (
        placeholder ??
        (mode === 'time'
          ? 'Pilih waktu'
          : mode === 'month'
            ? 'Pilih bulan'
            : mode === 'datetime'
              ? 'Pilih tanggal dan waktu'
              : 'Pilih tanggal')
      )
    }

    if (mode === 'time') return value

    const date = parseValue(value, mode)
    if (!date) return value

    if (mode === 'month') {
      return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`
    }

    const dateLabel = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
    return mode === 'datetime'
      ? `${dateLabel} · ${pad(date.getHours())}:${pad(date.getMinutes())}`
      : dateLabel
  }

  const adjustTime = (unit: 'hours' | 'minutes', amount: number) => {
    if (unit === 'hours') {
      setSelectedHours((hours) => (hours + amount + 24) % 24)
    } else {
      setSelectedMinutes((minutes) => (minutes + amount + 60) % 60)
    }
  }

  const renderCalendar = () => (
    <section className="min-w-0">
      <header className="mb-4 flex items-center justify-between">
        <h3 className="text-accent-silver text-sm font-semibold">
          {mode === 'month'
            ? currentYear
            : `${MONTHS[currentMonth]} ${currentYear}`}
        </h3>
        <div className="flex gap-1">
          <button
            type="button"
            aria-label={
              mode === 'month' ? 'Tahun sebelumnya' : 'Bulan sebelumnya'
            }
            onClick={() => changePeriod(-1)}
            className="rounded-lg px-2 py-1 text-gray-300 transition hover:bg-cyan-950/60 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label={
              mode === 'month' ? 'Tahun berikutnya' : 'Bulan berikutnya'
            }
            onClick={() => changePeriod(1)}
            className="rounded-lg px-2 py-1 text-gray-300 transition hover:bg-cyan-950/60 hover:text-cyan-200 focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            ›
          </button>
        </div>
      </header>

      {mode === 'month' ? (
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          {MONTHS.map((month, index) => {
            const isSelected =
              selectedDate?.getFullYear() === currentYear &&
              selectedDate.getMonth() === index

            return (
              <button
                key={month}
                type="button"
                disabled={isMonthDisabled(index)}
                onClick={() => {
                  setCurrentMonth(index)
                  setSelectedDate(new Date(currentYear, index, 1))
                }}
                className={`rounded-lg px-2 py-2 font-medium transition ${
                  isSelected
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-gray-300 hover:bg-cyan-950/60 hover:text-cyan-100'
                } disabled:cursor-not-allowed disabled:opacity-30`}
              >
                {month}
              </button>
            )
          })}
        </div>
      ) : (
        <>
          <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-gray-400">
            {WEEKDAYS.map((day) => (
              <span key={day} className="py-1">
                {day}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {Array.from({ length: firstWeekday }, (_, index) => (
              <span key={`empty-${index}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, index) => {
              const day = index + 1
              const selected =
                selectedDate?.getDate() === day &&
                selectedDate.getMonth() === currentMonth &&
                selectedDate.getFullYear() === currentYear
              const today = new Date()
              const isToday =
                today.getDate() === day &&
                today.getMonth() === currentMonth &&
                today.getFullYear() === currentYear
              const disabledDate = isDateDisabled(day)

              return (
                <button
                  key={day}
                  type="button"
                  disabled={disabledDate}
                  aria-pressed={selected}
                  onClick={() =>
                    setSelectedDate(new Date(currentYear, currentMonth, day))
                  }
                  className={`rounded-lg py-1.5 font-medium transition ${
                    selected
                      ? 'bg-cyan-500 text-slate-950'
                      : isToday
                        ? 'border border-cyan-500/40 text-cyan-200'
                        : 'text-gray-300 hover:bg-cyan-950/60 hover:text-cyan-100'
                  } disabled:cursor-not-allowed disabled:opacity-30`}
                >
                  {day}
                </button>
              )
            })}
          </div>
        </>
      )}
    </section>
  )

  const renderTimePicker = () => {
    const renderUnit = (unit: 'hours' | 'minutes') => {
      const currentValue = unit === 'hours' ? selectedHours : selectedMinutes
      const step = unit === 'hours' ? 1 : 5
      const label = unit === 'hours' ? 'jam' : 'menit'

      return (
        <div key={unit} className="flex flex-col items-center">
          <button
            type="button"
            aria-label={`Tambah ${label}`}
            onClick={() => adjustTime(unit, step)}
            className="rounded-lg px-3 py-1 text-gray-300 transition hover:bg-cyan-950/60 hover:text-cyan-200"
          >
            +
          </button>
          <span className="bg-primary-dark min-w-16 rounded-lg border border-cyan-900/70 px-3 py-2 text-center font-mono text-lg font-bold text-cyan-100">
            {pad(currentValue)}
          </span>
          <button
            type="button"
            aria-label={`Kurangi ${label}`}
            onClick={() => adjustTime(unit, -step)}
            className="rounded-lg px-3 py-1 text-gray-300 transition hover:bg-cyan-950/60 hover:text-cyan-200"
          >
            −
          </button>
        </div>
      )
    }

    return (
      <section
        className={`flex flex-col justify-center ${
          mode === 'datetime'
            ? 'border-t border-cyan-950/70 pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4'
            : ''
        }`}
      >
        <h3 className="mb-3 text-center text-xs font-semibold tracking-wider text-gray-400 uppercase sm:text-left">
          Waktu
        </h3>
        <div className="flex items-center justify-center gap-2">
          {renderUnit('hours')}
          <span className="text-lg font-bold text-gray-300">:</span>
          {renderUnit('minutes')}
        </div>
      </section>
    )
  }

  const renderPopover = () => {
    if (!isOpen || position.width === 0) return null

    const hasCalendar =
      mode === 'date' || mode === 'month' || mode === 'datetime'
    const hasTime = mode === 'time' || mode === 'datetime'

    return createPortal(
      <div
        ref={popoverRef}
        role="dialog"
        aria-label={label || 'Pilih tanggal dan waktu'}
        className="blue-cyan-theme bg-secondary-dark text-accent-silver fixed z-[1000] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-cyan-800/60 p-4 shadow-2xl shadow-slate-950/50"
        style={{
          top: position.top,
          left: position.left,
          width: position.width,
        }}
      >
        <div
          className={`grid gap-4 ${
            mode === 'datetime' ? 'sm:grid-cols-[1fr_auto]' : ''
          }`}
        >
          {hasCalendar && renderCalendar()}
          {hasTime && renderTimePicker()}
        </div>
        <footer className="mt-4 flex items-center justify-between border-t border-cyan-950/70 pt-4">
          {required ? (
            <span />
          ) : (
            <button
              type="button"
              onClick={() => {
                onChange(null)
                setIsOpen(false)
                triggerRef.current?.focus()
              }}
              className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-gray-400 transition hover:bg-cyan-950/50 hover:text-cyan-200"
            >
              Kosongkan
            </button>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false)
                triggerRef.current?.focus()
              }}
              className="w-16 rounded-lg border border-cyan-900/70 px-3 py-1.5 text-xs font-semibold text-gray-300 transition hover:bg-cyan-950/50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="w-16 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 focus-visible:outline-2 focus-visible:outline-cyan-200"
            >
              Pilih
            </button>
          </div>
        </footer>
      </div>,
      document.body
    )
  }

  return (
    <div className={`relative flex w-full flex-col gap-1 ${className}`}>
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-gray-300">
          {label}
          {required && <span className="ml-1 text-cyan-300">*</span>}
        </label>
      )}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        onClick={() => setIsOpen((open) => !open)}
        className={`bg-primary-dark flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border px-4 py-2 text-left text-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:cursor-not-allowed disabled:opacity-50 ${
          error
            ? 'border-red-400/80'
            : 'border-cyan-950/80 hover:border-cyan-700'
        } ${value ? 'text-accent-silver' : 'text-gray-400'}`}
      >
        <span className="min-w-0 flex-1 truncate">{displayValue()}</span>
        <svg
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-cyan-300"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          {mode === 'time' ? (
            <>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </>
          ) : (
            <>
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M16 3v4M8 3v4M3 10h18" />
            </>
          )}
        </svg>
      </button>
      {error && (
        <span id={`${id}-error`} className="text-xs text-red-300">
          {error}
        </span>
      )}
      {renderPopover()}
    </div>
  )
}

export default DateTimePicker
