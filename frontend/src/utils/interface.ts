import { FieldValue, Timestamp } from 'firebase/firestore'

export interface Product {
  id: string
  name: string
  description?: string
  image?: string
  price: number
  stock: number
  createdAt: number
  updatedAt: number
}

export type newProduct = Omit<Product, 'id' | 'createdAt' | 'updatedAt'>

export interface TransactionDoc {
  createdAt: Timestamp
  totalAmount: number
  paymentType: 'tunai' | 'qris'
  createBy: string
  transactionType: 'table' | 'PS'
  tableNumber?: number
  startTime: Timestamp
  endTime: Timestamp
  customerName?: string
}

export interface ProductItem {
  productName: string
  quantity: number
  price: number
}

export interface ActiveSession {
  id: string
  customerName: string
  startTime: Timestamp | FieldValue | number | { '.sv': string }
  durationSeconds: number | 'open'
  paymentType: 'now' | 'later'
  promoId?: string
  promoPrice?: number
  endTime?: Timestamp | FieldValue | number | { '.sv': string }
}

export interface PaymentData {
  customerName: string
  paymentType: 'tunai' | 'qris'
  transactionType: 'table'
  createBy: string
  totalAmount: number
  tableNumber: number
  createdAt: any
  startTime?: Timestamp | FieldValue | Date
  endTime?: Timestamp | FieldValue | Date
}

export interface PriceTier {
  from: string
  to: string
  price: number
}

export interface PlaystationManagement {
  type: 'PS' | 'Meja'
  switch: number
  id: string
  name: string
  pricingTiers: PriceTier[]
}

export interface TableManagement {
  type: 'standard'
  id: string
  name: string
  pricingTiers: PriceTier[]
  deviceId: string
  switch: number
}

export type Table = PlaystationManagement | TableManagement

export interface Promo {
  id: string
  name: string
  totalHour: number
  price: number
}

export interface RelayCardProps {
  id: number
  tableData: TableManagement
  onPaymentComplete: (payment: PaymentData) => void
  promos: Promo[]
  activeSession: ActiveSession | null // Pass active session data
}
