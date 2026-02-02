import { FieldValue, Timestamp } from 'firebase/firestore'

export interface UserDocs {
  uid: string
  name: string
  email: string
  role: 'admin' | 'employee'
  isActive: boolean
}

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
  transactionType: ProductManagement['type']
  tableNumber?: number
  startTime: Timestamp
  endTime: Timestamp
  customerName?: string
  switch: number
  relatedTransactionId?: string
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

export interface ProductManagement {
  type: 'PS' | 'vip1' | 'vip2'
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

export type PaymentMethodEnum = 'tunai' | 'qris' | 'bb'

export interface Reservations {
  createBy: string
  customerName: string
  phoneNumber: number
  location: string
  tableNumber: number
  totalHour: number
  startTime: number
  autoTurnOn: boolean
  id: string
}

export type EmployeeRole = 'WAITERS' | 'OB' | 'BARISTA' | 'RACKER'

export interface FormEmployeeContract {
  createdAt: Date
  creator: string
  creatorJobTitle: 'Chief Executive Officer' | 'Manager'
  employeeName: string
  employeeRole: EmployeeRole
  dob: Date
  PlaceofBirth: string
  address: string
  idNumber: string
  effectiveDate: Date
  endDate: Date
  salary: number
}
