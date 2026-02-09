import { Timestamp } from "firebase-admin/firestore";
import "escpos";

declare module "escpos" {
  interface Printer {
    raw(data: Buffer): this;
  }
}

export type PaymentMethodEnum = "tunai" | "qris" | "bb";
export type TransactionType = "PS" | "vip1" | "vip2";
export type PaymentOptionType = "now" | "later";

export interface PriceTier {
  from: string;
  to: string;
  price: number;
}

export interface Promo {
  id: string;
  name: string;
  totalHour: number;
  price: number;
  promoCode?: string;
}

export interface ControlRelay {
  customerName: string;
  relay: number;
  on: boolean;
  duration: number;
  paymentType: PaymentMethodEnum;
  transactionType: TransactionType;
  location?: TransactionType; // Location for routing (vip1, vip2, PS)
  createBy: string;
  paymentOption: PaymentOptionType;
  pricingTiers: PriceTier[];
  promos: Promo[];
  selectedPromoId: string | null;
  tableId: string;
  isExtension: false;
  previousTransactionId?: string;
}

export interface Reservations {
  createBy: string;
  customerName: string;
  phoneNumber: number;
  location: TransactionType;
  tableNumber: number;
  totalHours: number;
  startTime: number;
  autoTurnOn: boolean;
  id: string;
  createdAt: Timestamp;
}

export interface PrinterData {
  peiceHour: number;
  runningTimeSeconds: number;
  cashierName: string;
  customerName: string;
  totalAmount: number;
  roomName: string;
  table: string;
}
