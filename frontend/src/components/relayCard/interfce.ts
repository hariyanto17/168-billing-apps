import { PaymentMethodEnum, ProductManagement, Promo } from '@/utils/interface'
import { Socket } from 'socket.io-client'

export interface PSRelayCardProps {
  tableData: ProductManagement
  socket: Socket | null
  isConnected: boolean
  promos: Promo[]
}

export type PaymentOptionType = 'now' | 'later'

export interface ActionButtonsProps {
  isAddingTime: boolean
  setIsAddingTime: (value: boolean) => void
  isTransferring: boolean
  setIsTransferring: (value: boolean) => void
  selectedPromoId: string | null
  handlePromoChange: (promoId: string) => void
  promos: Promo[]
  selectedDuration: number | 'open'
  setSelectedDuration: (duration: number | 'open') => void
  setSelectedPromoId: (id: string | null) => void
  handleAddTime: () => void
  targetRelay: number | ''
  setTargetRelay: (relay: number | '') => void
  handleTransfer: () => void
  relayNumber: number
  paymentOption: PaymentOptionType
  paymentMethod: PaymentMethodEnum
  setPaymentMethod: (method: PaymentMethodEnum) => void
  type: ProductManagement['type']
  handleTurnOff: () => void
}

export interface UpdateSplitRowAmount {
  index: number
  field: 'amount'
  value: string
}

export interface UpdateSplitRowMethod {
  index: number
  field: 'method'
  value: PaymentMethodEnum
}
