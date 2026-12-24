import "escpos";

declare module "escpos" {
  interface Printer {
    raw(data: Buffer): this;
  }
}

export type PaymentMethodEnum = "tunai" | "transfer" | "bb";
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
  paymentOption: PaymentOptionType;
  pricingTiers: PriceTier[];
  promos: Promo[];
  selectedPromoId: string | null;
  tableId: string;
  isExtension: boolean;
  previousTransactionId?: string;
}

export interface PrinterData {
  peiceHour: number;
  runningTimeSeconds: number;
  cashierName: string;
  paymentType: PaymentMethodEnum;
  isPreview?: boolean;
  customerName: string;
  totalAmount: number;
  roomName: string;
  table: string;
  productItems?: Array<{
    productName: string;
    quantity: number;
    lineTotal: number;
  }>;
}

export interface ProductSaleReceiptData {
  id: string;
  isPreview?: boolean;
  orderType?: string;
  customerName?: string | null;
  cashierName: string;
  totalAmount: number;
  note: string | null;
  createdAt: Date | string;
  items: Array<{
    productName: string;
    quantity: number;
    lineTotal: number;
  }>;
  payments: Array<{
    paymentType: string;
    amount: number;
  }>;
}

export interface DailyFinanceSummaryPrintData {
  dateLabel: string;
  cashierName: string;
  meja: { tunai: number; transfer: number };
  alcohol: { tunai: number; transfer: number };
  produk: { tunai: number; transfer: number };
  total: number;
}
