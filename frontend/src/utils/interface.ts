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

import { PricingTier } from '@shared-types/pricingTier'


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
import { Promo } from '@shared-types/promo'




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
  phoneNumber: string
  location: string
  tableNumber: number
  totalHours: number
  startTime: string // ISO string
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

// Transaction interface for PostgreSQL (from be-vip1)
export interface TransactionDoc {
  id: string
  cashierName: string
  customerName: string
  switch: number
  startTime: Date | string
  endTime: Date | string
  durationSeconds?: number
  paymentType: PaymentMethodEnum
  paymentOption: PaymentOptionType
  pricingType: string
  location: TransactionType
  promoId?: string
  tableId: string
  totalAmount: number
  note?: string
  createdAt: Date | string
  updatedAt: Date | string
  // Alias for compatibility
  transactionType?: TransactionType
  createBy?: string
  // Alias for compatibility (Firebase used tableNumber)
  tableNumber?: number
  // For chart compatibility
  items?: any[]
}

// Helper function to get Date from various formats
export const getSafeDate = (dateValue: Date | string | undefined): Date => {
  if (!dateValue) return new Date()
  if (dateValue instanceof Date) return dateValue
  return new Date(dateValue)
}

// Helper function to convert PostgreSQL transaction to chart-compatible format
export const toChartTransaction = (trx: TransactionDoc): TransactionDoc => {
  return {
    ...trx,
    // Ensure createdAt is a Date object
    createdAt: getSafeDate(trx.createdAt),
    startTime: getSafeDate(trx.startTime),
    endTime: getSafeDate(trx.endTime),
    // Map location to transactionType for chart compatibility
    transactionType: trx.location || trx.transactionType,
    createBy: trx.cashierName,
  }
}
