// shared/types/transaction.ts

import { PaymentOption, PaymentType, PlayInLocation } from "./common";

// Payment for split payments
export interface Payment {
    id: string;
    paymentType: PaymentType;
    amount: number;
    createdAt: Date;
    transactionId: string;
}

export interface Transaction {
    id: string;
    branchId?: string;
    cashierName: string;
    customerName: string;
    switch: number;
    startTime: Date;
    endTime: Date;
    durationSeconds: number;
    paymentType: PaymentType;
    paymentOption: PaymentOption;
    paymentStatus?: "unpaid" | "partial" | "paid";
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

export type NewTransaction = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;