export interface ApiResponseSuccess<T, M = null> {
  status: "success";
  message: string;
  data: T;
  meta?: M;
}

export interface ApiResponseError {
  status: "error";
  code: string;
  message: string;
}

export type ApiResponse<T, M = null> = ApiResponseSuccess<T, M> | ApiResponseError;

export type PaymentMethodEnum = "tunai" | "qris" | "bb";
export type TransactionType = 'ps' | 'vip1' | 'vip2'
export type PaymentOptionType = "now" | "later";

export interface PricingTier {
  id: string
  name: string
  fromHour: number
  toHour: number
  price: number
}


export interface Table {
  id: string
  name: string
  switch: number
  type: TransactionType
  createdAt: string
  updatedAt: string
  pricingTiers: PricingTier[]
}

export interface ControlRelay {
  customerName: string;
  relay: number;
  on: boolean;
  duration: number;
  paymentType: PaymentMethodEnum;
  location: TransactionType; // Location for routing (vip1, vip2, PS)
  createBy: string;
  paymentOption: PaymentOptionType;
  pricingTiers: PricingTier[];
  promos: Promo[];
  selectedPromoId: string | null;
  tableId: string;
  isExtension: boolean;
  previousTransactionId?: string;
}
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
  transactionType: Table['type']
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



export interface TableManagement {
  type: 'standard'
  id: string
  name: string
  pricingTiers: PricingTier[]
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
