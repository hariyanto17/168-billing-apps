import React from 'react'

interface ModalProps {
  show: boolean
  children: React.ReactNode
  onClose: () => void
}

const Modal = ({ show, children, onClose }: ModalProps) => {
  return (
    <div
      className={`fixed inset-0 z-10 transition-opacity duration-300 ease-in-out ${
        show ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/20" />
      <div
        className={`bg-secondary-dark absolute top-6 right-6 bottom-6 w-full max-w-xl transform rounded-xl shadow-xl transition-transform duration-300 ease-in-out ${
          show ? 'translate-x-0' : 'translate-x-full'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6">{children}</div>
      </div>
    </div>
  )
}

export default Modal
