export type PaymentMethodEnum = "tunai" | "qris" | "bb";
export type TransactionType = "vip2";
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
