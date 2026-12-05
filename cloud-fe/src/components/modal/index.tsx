import React, { useEffect } from 'react'

interface ModalProps {
  show: boolean
  children: React.ReactNode
  onClose: () => void
  extraClasses?: string
  ariaLabel?: string
}

const Modal = ({
  show,
  children,
  onClose,
  extraClasses,
  ariaLabel = 'Dialog',
}: ModalProps) => {
  useEffect(() => {
    if (!show) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [show, onClose])

  return (
    <div
      className={`fixed inset-0 z-10 transition-opacity duration-300 ease-in-out ${
        show ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/20" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        className={`bg-secondary-dark absolute right-0 bottom-0 left-0 mx-auto h-3/4 w-full max-w-[calc(100vw-48px)] transform rounded-t-xl shadow-xl transition-transform duration-300 ease-in-out md:top-6 md:right-6 md:bottom-6 md:left-auto md:mx-0 md:h-auto md:max-w-xl md:rounded-xl ${
          show
            ? 'translate-y-0 md:translate-x-0'
            : 'translate-y-full md:translate-x-full md:translate-y-0'
        } `}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`p-6 ${extraClasses ?? ''}`}>{children}</div>
      </div>
    </div>
  )
}

export default Modal
