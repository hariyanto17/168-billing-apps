'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'

interface CurrencyInputProps {
  id?: string
  name?: string
  value?: number | string | null
  onChange: (value: number) => void
  label?: string
  placeholder?: string
  error?: string
  disabled?: boolean
  required?: boolean
  min?: number
  max?: number
  className?: string
  inputClassName?: string
}

const parseCurrencyValue = (value: number | string | null | undefined) => {
  if (value === null || value === undefined || value === '') return null

  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.trunc(value) : null
  }

  const digits = value.replace(/\D/g, '')
  if (!digits) return null

  const parsed = Number.parseInt(digits, 10)
  return Number.isFinite(parsed) ? parsed : null
}

const formatRupiah = (value: number | string | null | undefined) => {
  const amount = parseCurrencyValue(value)
  return amount === null || amount === 0
    ? ''
    : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(
        amount
      )
}

const getCursorFromDigitCount = (value: string, digitCount: number) => {
  if (digitCount <= 0) return 0

  let digitsSeen = 0
  for (let index = 0; index < value.length; index += 1) {
    if (/\d/.test(value[index])) digitsSeen += 1
    if (digitsSeen === digitCount) return index + 1
  }
  return value.length
}

const CurrencyInput = ({
  id,
  name,
  value,
  onChange,
  label,
  placeholder = '100.000',
  error,
  disabled = false,
  required = false,
  min = 0,
  max,
  className = '',
  inputClassName = '',
}: CurrencyInputProps) => {
  const generatedId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [displayValue, setDisplayValue] = useState(() => formatRupiah(value))
  const inputId = id ?? generatedId

  useEffect(() => {
    setDisplayValue(formatRupiah(value))
  }, [value])

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const rawValue = event.currentTarget.value
    const cursorPosition = event.currentTarget.selectionStart ?? rawValue.length
    const digitsBeforeCursor = rawValue
      .slice(0, cursorPosition)
      .replace(/\D/g, '').length
    const digits = rawValue.replace(/\D/g, '')
    let amount = digits ? Number.parseInt(digits, 10) : 0
    if (!Number.isFinite(amount)) amount = Number.MAX_SAFE_INTEGER
    amount = Math.min(amount, Number.MAX_SAFE_INTEGER)

    if (Number.isFinite(min)) amount = Math.max(amount, min)
    if (max !== undefined && Number.isFinite(max)) {
      amount = Math.min(amount, max)
    }

    amount = Math.trunc(amount)
    const formattedValue = formatRupiah(amount)
    setDisplayValue(formattedValue)
    onChange(amount)

    window.requestAnimationFrame(() => {
      if (!inputRef.current) return
      const maxDigits = String(Math.abs(amount)).length
      const nextCursor = getCursorFromDigitCount(
        formattedValue,
        Math.min(digitsBeforeCursor, maxDigits)
      )
      inputRef.current.setSelectionRange(nextCursor, nextCursor)
    })
  }

  return (
    <div className={`flex w-full flex-col gap-1 ${className}`}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-gray-300">
          {label}
          {required && <span className="ml-1 text-cyan-300">*</span>}
        </label>
      )}
      <div
        className={`bg-primary-dark flex min-h-11 w-full items-center overflow-hidden rounded-xl border transition focus-within:ring-2 ${
          error
            ? 'border-red-400/80 focus-within:ring-red-400/20'
            : 'border-cyan-950/80 focus-within:border-cyan-700 focus-within:ring-cyan-400/20'
        }`}
      >
        <span className="border-r border-cyan-950/70 bg-cyan-950/30 py-2.5 pr-2 pl-3.5 text-sm font-bold text-cyan-200">
          Rp
        </span>
        <input
          ref={inputRef}
          id={inputId}
          name={name}
          type="text"
          inputMode="numeric"
          value={displayValue}
          onChange={handleChange}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className={`currency-input-field text-accent-silver ml-1 min-w-0 flex-1 bg-transparent py-2.5 pr-3 pl-0 text-sm font-semibold placeholder-gray-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${inputClassName}`}
        />
      </div>
      {error && (
        <span id={`${inputId}-error`} className="text-xs text-red-300">
          {error}
        </span>
      )}
    </div>
  )
}

export default CurrencyInput
