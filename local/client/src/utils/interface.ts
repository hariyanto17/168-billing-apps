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

export type PaymentMethodEnum = "tunai" | "transfer" | "bb";
export type PaymentOptionType = "now" | "later";

import { PricingTier } from '@shared-types/pricingTier'

export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
  image?: string;
}

export interface Table {
  id: string
  name: string
  switch: number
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
  createBy: string;
  paymentOption: PaymentOptionType;
  pricingTiers: PricingTier[];
  promos: Promo[];
  selectedPromoId: string | null;
  tableId: string;
  isExtension: boolean;
  previousTransactionId?: string;
}
import { Promo } from '@shared-types/promo'



export interface TableManagement {
  type: 'standard'
  id: string
  name: string
  pricingTiers: PricingTier[]
  deviceId: string
  switch: number
}

export interface Reservations {
  createBy: string
  customerName: string
  phoneNumber: string
  tableNumber: number
  totalHours: number
  startTime: string // ISO string
  autoTurnOn: boolean
  id: string
}

// Transaction interface for the Local PostgreSQL backend.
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
  promoId?: string
  tableId: string
  totalAmount: number
  note?: string
  createdAt: Date | string
  updatedAt: Date | string
  transactionKind?: 'table' | 'product'
  createBy?: string
  // Alias for compatibility (Firebase used tableNumber)
  tableNumber?: number
  // For chart compatibility
  items?: ChartItem[]
}

/** Chart item for transaction charts */
export interface ChartItem {
  name: string;
  price: number;
  quantity: number;
}

/** Socket data received for relay state updates */
export interface RelaySocketData {
  on: boolean;
  remaining: number;
  running: number;
  hourlyRate: number;
  currentPayment: number;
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
    createBy: trx.cashierName,
  }
}
