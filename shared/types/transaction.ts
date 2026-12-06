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
    transactionKind?: "table" | "product";
    items?: Array<{
        productId: string;
        productName: string;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
    }>;
}

export type NewTransaction = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;