// shared/types/common.ts

import { PricingTier } from "./pricingTier";
import { Promo } from "./promo";


// Prisma enums as TypeScript types
export type Role = 'admin' | 'employee';
export type PaymentType = 'tunai' | 'transfer' | 'bb';
export type PaymentOption = 'now' | 'later';
export type PricingType = 'hourly' | 'promo';
export type ReservationStatus = 'pending' | 'active' | 'completed' | 'cancelled';
export type SuggestionStatus = 'I' | 'G' | 'B' | 'D';

export interface RelayData {
    on: boolean;
    endTime: Date | null;
    startTime: Date
    timer: ReturnType<typeof setTimeout> | null;
    pricingTiers: PricingTier[];
    promos: Promo[];
    customerName: string | null;
    tableId: string;
    relay: number;
    promoId?: string
    selectedPromoId?: string | null
    previousTransactionId?: string | null;
    billingSessionId?: string;
    paymentType: PaymentType
    paymentOption: PaymentOption;
    cashierName: string;
    billingTimezone?: string;
}


export interface ControlRelay {
    on: boolean;
    cashierName: string;
    customerName: string;
    relay: number;
    duration: number;
    paymentType: PaymentType;
    paymentOption: PaymentOption;
    pricingTiers: PricingTier[];
    promos: Promo[];
    selectedPromoId: string | null;
    tableId: string;
    isExtension: boolean;
    previousTransactionId?: string;
}

/** Socket data received for relay state updates */
export interface RelaySocketData {
    on: boolean;
    remaining: number;
    running: number;
    hourlyRate: number;
    currentPayment: number;
    paymentOption: PaymentOption
}