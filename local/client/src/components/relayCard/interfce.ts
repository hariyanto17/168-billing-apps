import { PaymentMethodEnum, Table } from '@/utils/interface'
import { Promo } from '@shared-types/promo'
import { PaymentOption, PaymentType } from '@shared-types/index'
import { Socket } from 'socket.io-client'

export interface RelayCardProps {
  tableData: Table
  socket: Socket | null
  isConnected: boolean
  promos: Promo[]
  allTables: Table[]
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
  setSelectedDuration: React.Dispatch<
    React.SetStateAction<number | 'open'>
  >
  setSelectedPromoId: (id: string | null) => void
  handleAddTime: () => void
  targetTableId: string | ''
  setTargetTableId: (id: string | '') => void
  validTransferTargets: Table[]
  handleTransfer: () => void
  paymentOption: PaymentOption
  paymentType: PaymentType
  setPaymentType: React.Dispatch<React.SetStateAction<PaymentType>>
  handleTurnOff: () => void
  handleCafe: () => void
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
