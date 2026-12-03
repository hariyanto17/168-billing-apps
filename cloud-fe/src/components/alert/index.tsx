'use client'

import { RootState } from '@/lib/redux/store'
import React, { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'

import { hideAlert, resetAlert } from '@/lib/redux/slice/alertSlice'

const ICONS: Record<string, React.ReactNode> = {
  success: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      d="M5 13l4 4L19 7"
    />
  ),
  error: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      d="M6 18L18 6M6 6l12 12"
    />
  ),
  warning: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
    />
  ),
  info: (
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
    />
  ),
}

const Alert = () => {
  const dispatch = useDispatch()
  const { animationState, title, description, type, dismissal } = useSelector(
    (state: RootState) => state.alert
  )

  useEffect(() => {
    let hideTimeout: NodeJS.Timeout
    let resetTimeout: NodeJS.Timeout

    if (animationState === 'in' && dismissal === 'auto') {
      hideTimeout = setTimeout(() => {
        dispatch(hideAlert())
      }, 3000)
    }

    if (animationState === 'out') {
      resetTimeout = setTimeout(() => {
        dispatch(resetAlert())
      }, 500)
    }

    return () => {
      clearTimeout(hideTimeout)
      clearTimeout(resetTimeout)
    }
  }, [animationState, dismissal, dispatch])

  const toastColorClass = `toast-${type}`
  const animationClass =
    animationState === 'in'
      ? 'alert-in'
      : animationState === 'out'
        ? 'alert-out'
        : ''
  if (animationState === 'hidden') {
    return null
  }

  return (
    <div className={`custom-toast ${toastColorClass} ${animationClass}`}>
      <svg
        className="toast-icon"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
      >
        {ICONS[type]}
      </svg>
      <div className="message-wrapper">
        <p className="title">{title}</p>
        {description && <p className="description">{description}</p>}
      </div>
      {dismissal === 'manual' && (
        <button onClick={() => dispatch(hideAlert())} className="close-button">
          &times;
        </button>
      )}
    </div>
  )
}

export default Alert
