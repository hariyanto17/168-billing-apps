/**
 * VIP-1 API Service
 * Service wrapper untuk komunikasi dengan Backend VIP-1 (PostgreSQL API)
 * Backend VIP-2 tidak memiliki koneksi langsung ke PostgreSQL
 */

import vipBackendApi from "../utils/axios";
import { logger } from "./logger";
import { Reservations, TransactionType } from "../utils/interface";

export interface TransactionData {
    relay: number;
    startTime: number | Date | string;
    endTime: number | Date | string;
    totalAmount: number;
    pricingType?: string;
    promoName?: string | null;
    createBy: string;
    customerName: string;
    paymentType: "tunai" | "qris" | "bb";
    transactionType: string;
    paymentOption: string;
    selectedPromoId?: string | null;
    note?: string | null;
    previousTransactionId?: string | null;
    tableNumber: string;
    durationSeconds?: number;
    [key: string]: any;
}

/**
 * Save transaction to VIP-1 PostgreSQL via API
 */
export const saveTransaction = async (
    data: TransactionData
): Promise<{ success: boolean; id?: string; error?: string }> => {
    try {
        const {
            relay,
            startTime,
            endTime,
            totalAmount,
            pricingType,
            promoName,
            ...otherData
        } = data;

        // Parse timestamps
        const parseTime = (t: number | Date | string): string => {
            if (t instanceof Date && !isNaN(t.getTime())) return t.toISOString();
            if (typeof t === "number" && Number.isFinite(t)) return new Date(t).toISOString();
            if (typeof t === "string" && !isNaN(Date.parse(t))) return new Date(t).toISOString();
            return new Date().toISOString();
        };

        const startTimeISO = parseTime(startTime);
        const endTimeISO = parseTime(endTime);

        // Calculate duration in seconds
        const durationSeconds = Math.round(
            (new Date(endTimeISO).getTime() - new Date(startTimeISO).getTime()) / 1000
        );

        const transactionData = {
            createBy: otherData.createBy || "system",
            customerName: otherData.customerName || "Guest",
            switch: relay,
            startTime: startTimeISO,
            endTime: endTimeISO,
            durationSeconds,
            paymentType: otherData.paymentType || "tunai",
            transactionType: otherData.transactionType || "vip2",
            paymentOption: otherData.paymentOption || "now",
            selectedPromoId: otherData.selectedPromoId || null,
            totalAmount,
            pricingType: pricingType || "hourly",
            promoName: promoName || null,
            note: otherData.note || null,
            previousTransactionId: otherData.previousTransactionId || null,
            relatedTransactionId: `VIP2-${Date.now()}-${relay}`,
            tableNumber: otherData.tableNumber || relay.toString(),
        };

        const response = await vipBackendApi.post("/transaction", transactionData);
        const transactionId = response.data?.data?.id;

        logger.info("[VIP-1 API] Transaction created successfully", { id: transactionId });

        return { success: true, id: transactionId };
    } catch (error: any) {
        logger.error("[VIP-1 API] Failed to save transaction", {
            error: error.response?.data || error.message,
        });
        return {
            success: false,
            error: error.response?.data?.message || error.message
        };
    }
};

/**
 * Get table by switch and type from VIP-1
 */
export const getTableBySwitchAndType = async (
    switchId: number,
    type: TransactionType
): Promise<{ pricingTiers: any[]; tableId: string } | null> => {
    try {
        const response = await vipBackendApi.get(`/tables?switch=${switchId}&type=${type}`);
        const tables = response.data?.data || [];

        if (tables.length === 0) {
            logger.warn("[VIP-1 API] No table found", { switchId, type });
            return null;
        }

        const table = tables[0];
        return {
            pricingTiers: table.pricingTiers || [],
            tableId: table.id,
        };
    } catch (error: any) {
        logger.error("[VIP-1 API] Failed to get table", {
            error: error.response?.data || error.message,
            switchId,
            type,
        });
        return null;
    }
};

/**
 * Get all reservations from VIP-1
 */
export const getAllReservation = async (): Promise<Reservations[]> => {
    try {
        const response = await vipBackendApi.get("/reservations");
        const reservations = response.data?.data || [];

        // Convert to expected format
        return reservations.map((r: any) => ({
            id: r.id,
            autoTurnOn: r.autoTurnOn,
            createBy: r.createBy,
            createdAt: { toDate: () => new Date(r.createdAt) }, // Mimic Firestore Timestamp
            customerName: r.customerName,
            location: r.location,
            phoneNumber: r.phoneNumber,
            startTime: r.startTime,
            tableNumber: r.tableNumber,
            totalHours: r.totalHours,
        }));
    } catch (error: any) {
        logger.error("[VIP-1 API] Failed to get reservations", {
            error: error.response?.data || error.message,
        });
        return [];
    }
};

/**
 * Delete reservation by ID from VIP-1
 */
export const deleteReservationById = async (reservationId: string): Promise<boolean> => {
    try {
        await vipBackendApi.delete(`/reservations/${reservationId}`);
        logger.info("[VIP-1 API] Reservation deleted successfully", { id: reservationId });
        return true;
    } catch (error: any) {
        logger.error("[VIP-1 API] Failed to delete reservation", {
            error: error.response?.data || error.message,
            id: reservationId,
        });
        return false;
    }
};

/**
 * Get all tables from VIP-1
 */
export const getAllTables = async (): Promise<any[]> => {
    try {
        const response = await vipBackendApi.get("/tables");
        return response.data?.data || [];
    } catch (error: any) {
        logger.error("[VIP-1 API] Failed to get tables", {
            error: error.response?.data || error.message,
        });
        return [];
    }
};

/**
 * Get all promos from VIP-1
 */
export const getAllPromos = async (): Promise<any[]> => {
    try {
        const response = await vipBackendApi.get("/promos");
        return response.data?.data || [];
    } catch (error: any) {
        logger.error("[VIP-1 API] Failed to get promos", {
            error: error.response?.data || error.message,
        });
        return [];
    }
};
