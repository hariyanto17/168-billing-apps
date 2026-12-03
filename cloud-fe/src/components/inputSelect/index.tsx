'use client'

import React, { SelectHTMLAttributes, useState } from 'react'

interface InputSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  description?: string
}

const InputSelect = ({
  label,
  description,
  error,
  children,
  ...props
}: InputSelectProps) => {
  const [focus, setFocus] = useState(false)

  return (
    <div className="relative mb-4 flex flex-col">
      {label && (
        <label
          htmlFor={props.id}
          className="bg-secondary-dark absolute -top-2 left-3 z-10 rounded-md px-1 text-xs font-normal text-gray-300"
        >
          {label}
        </label>
      )}
      <div
        className={`relative overflow-hidden rounded-lg border p-2 ${
          focus ? 'border-[#8e2de2]' : 'border-gray-700'
        } transition-colors duration-200`}
      >
        <select
          id={props.id}
          className="w-full text-gray-200 placeholder-gray-400 focus:outline-none"
          {...props}
          onFocus={(e) => {
            setFocus(true)
            props.onFocus?.(e)
          }}
          onBlur={(e) => {
            setFocus(false)
            props.onBlur?.(e)
          }}
        >
          {children}
        </select>
      </div>
      {description && (
        <p className="mt-1 ml-1 text-xs font-normal text-gray-400">
          {description}
        </p>
      )}
      {error && (
        <p className="mt-1 ml-1 text-xs font-normal text-red-500">{error}</p>
      )}
    </div>
  )
}

export default InputSelect
