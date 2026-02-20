import { Timestamp } from "firebase-admin/firestore";
import "escpos";

declare module "escpos" {
  interface Printer {
    raw(data: Buffer): this;
  }
}

export type PaymentMethodEnum = "tunai" | "qris" | "bb";
export type TransactionType = "ps" | "vip1" | "vip2";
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
}

export interface ControlRelay {
  on: boolean;
  createBy: string;
  customerName: string;
  relay: number;
  duration: number;
  paymentType: PaymentMethodEnum;
  location?: TransactionType; // Location for routing (vip1, vip2, PS)
  paymentOption: PaymentOptionType;
  pricingTiers: PriceTier[];
  promos: Promo[];
  selectedPromoId: string | null;
  tableId: string;
  isExtension: boolean;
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
