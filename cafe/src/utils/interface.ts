import { NativeStackNavigationProp } from "@react-navigation/native-stack";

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
export type PlayInLocation = 'ps' | 'vip1' | 'vip2';

export interface PricingTier {
    from: string; // e.g., "10:00"
    to: string;   // e.g., "18:00"
    price: number;
}

export interface User {
    id: string;
    name: string;
    email: string;
    role: 'admin' | 'employee';
    isActive: boolean;
}

export interface Payment {
    id: string;
    paymentType: PaymentMethodEnum;
    amount: number;
    createdAt: Date;
    transactionId: string;
}

export interface Transaction {
    id: string;
    cashierName: string;
    customerName: string;
    switch: number;
    startTime: Date;
    endTime: Date;
    durationSeconds: number;
    paymentType: PaymentMethodEnum;
    paymentOption: PaymentOptionType;
    pricingType: string;
    location: PlayInLocation;
    promoId?: string;
    tableId: string;
    totalAmount: number;
    note?: string;
    createdAt: Date;
    updatedAt: Date;
    payments?: Payment[];
}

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
// shared/types/promo.ts

export interface Promo {
    id: string;
    name: string;
    totalHour: number;
    price: number;
    createdAt: string;
    updatedAt: string;
}

export interface CreatePromoDto {
    name: string;
    totalHour: number;
    price: number;
}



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
    // Map location to transactionType for chart compatibility
    transactionType: trx.location || trx.transactionType,
    createBy: trx.cashierName,
  }
}




/**
 * NAVIGATION
 */

export type RootStackParamList = {
  Login: undefined;
  Register: undefined;
  MainApp: { role: UserRole };
  Splash: undefined;
};

export type RootTabParamList = {
  HomeScreen: undefined;
  KdsScreen: undefined;
  WaitersScreen: undefined;
  ProfileScreen: undefined;
};

export type UserRole = 'cashier' | 'waiters' | 'admin';

export interface AuthState {
  user: User | null;
  token: string | null;
  role: UserRole | null;
}

export type RootStackNavigationProp =
  NativeStackNavigationProp<RootStackParamList>;