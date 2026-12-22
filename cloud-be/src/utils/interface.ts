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
