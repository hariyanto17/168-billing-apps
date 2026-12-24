// shared/types/transaction.ts

import { PaymentOption, PaymentType } from "./common";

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
    billingSessionId?: string;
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
    promoId?: string;
    tableId: string;
    totalAmount: number;
    note?: string;
    createdAt: Date;
    updatedAt: Date;
    payments?: Payment[];
    transactionKind?: "table" | "product";
    orderType?: "table" | "cafe" | "courier";
    items?: Array<{
        productId: string;
        productName: string;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
        categoryName?: string;
    }>;
    tableTotalAmount?: number;
    cafeTotalAmount?: number;
    cafeItems?: Array<{
        id: string;
        productId: string;
        productName: string;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
    }>;
}

export type NewTransaction = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;