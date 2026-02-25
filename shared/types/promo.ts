// shared/types/promo.ts

export interface Promo {
    id: string;
    name: string;
    totalHour: number;
    price: number;
    createdAt: string;
    updatedAt: string;
}

export interface CreatePromoDto {
    name: string;
    totalHour: number;
    price: number;
}