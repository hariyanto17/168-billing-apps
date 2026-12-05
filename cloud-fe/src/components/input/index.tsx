'use client'

import React, { InputHTMLAttributes } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  description?: string
  extraContainerClasses?: string
}

const Input = ({
  label,
  description,
  error,
  extraContainerClasses,
  ...props
}: InputProps) => {
  return (
    <div
      className={`relative mb-4 flex flex-col ${extraContainerClasses || ''}`}
    >
      {label && (
        <label
          htmlFor={props.id}
          className="bg-secondary-dark absolute -top-2 left-3 z-10 rounded-md px-1 text-xs font-normal text-gray-300"
        >
          {label}
        </label>
      )}
      <div className="auth-input-wrapper relative overflow-hidden rounded-lg border border-gray-700 p-2 transition-colors duration-200 focus-within:border-cyan-400">
        <input
          id={props.id}
          className="auth-input-field w-full bg-[#2d3748] text-gray-200 placeholder-gray-400 focus:outline-none"
          {...props}
        />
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

export default Input
