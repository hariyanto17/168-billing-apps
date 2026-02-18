// shared/types/transaction.ts

import { PaymentOption, PaymentType, PlayInLocation } from "./common";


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
    pricingType: string;
    location: PlayInLocation;
    promoId?: string;
    tableId: string;
    totalAmount: number;
    note?: string;
    createdAt: Date;
    updatedAt: Date;
}

export type NewTransaction = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;