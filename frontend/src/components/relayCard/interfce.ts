import { PaymentMethodEnum, Table } from '@/utils/interface'
import { Promo } from '@shared-types/promo'
import { PaymentOption, PaymentType } from '@shared-types/index'
import { Socket } from 'socket.io-client'

export interface RelayCardProps {
  tableData: Table
  socket: Socket | null
  isConnected: boolean
  promos: Promo[]
}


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
  paymentOption: PaymentOption
  paymentType: PaymentType
  setPaymentType: React.Dispatch<React.SetStateAction<PaymentType>>
  type: Table['type']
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
