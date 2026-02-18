// shared/types/reservation.ts

import { ReservationStatus } from "./common";


export interface Reservation {
    id: string;
    autoTurnOn: boolean;
    createBy: string;
    createdAt: Date;
    customerName: string;
    phoneNumber: string;
    startTime: Date;
    tableId: string;
    totalHours: number;
    status: ReservationStatus;
    notes?: string | null;
    updatedAt: Date;
}

export interface CreateReservationDto {
    autoTurnOn: boolean;
    createBy: string;
    customerName: string;
    phoneNumber: string;
    startTime: Date;
    tableId: string;
    totalHours: number;
    notes?: string;
}

export interface UpdateReservationDto {
    autoTurnOn?: boolean;
    customerName?: string;
    phoneNumber?: string;
    startTime?: Date;
    totalHours?: number;
    status?: ReservationStatus;
    notes?: string;
    tableId?: string;
}

export interface ReservationQuery {
    status?: ReservationStatus;
    date?: string;
    createBy?: string;
    tableNumber?: number;
}
