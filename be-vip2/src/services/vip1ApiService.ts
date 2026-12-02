/**
 * VIP-1 API Service
 * Service wrapper untuk komunikasi dengan Backend VIP-1 (PostgreSQL API)
 * Backend VIP-2 tidak memiliki koneksi langsung ke PostgreSQL
 */

import vipBackendApi from "../utils/axios";
import { logger } from "./logger";
import { NewTransaction } from "@shared-types/transaction";
import { Reservation, Table } from "@shared-types/index";
import { printerService } from "./printer";


/**
 * Save transaction to VIP-1 PostgreSQL via API
 */
export const saveTransaction = async (
    data: NewTransaction
): Promise<{ success: boolean; id?: string; error?: string }> => {
    try {


        // Parse timestamps
        const parseTime = (t: number | Date | string): Date => {
            if (t instanceof Date && !isNaN(t.getTime())) return t;
            if (typeof t === "number" && Number.isFinite(t)) return new Date(t);
            if (typeof t === "string" && !isNaN(Date.parse(t))) return new Date(t);
            return new Date();
        };

        const startTimeDate = parseTime(data.startTime);
        const endTimeDate = parseTime(data.endTime);

        // Calculate duration in seconds
        const durationSeconds = Math.round(
            (endTimeDate.getTime() - startTimeDate.getTime()) / 1000
        );

        const transactionData = {
            cashierName: data.cashierName || "system",
            customerName: data.customerName || "Guest",
            switch: data.switch,
            startTime: startTimeDate,
            endTime: endTimeDate,
            durationSeconds,
            paymentType: data.paymentType || "tunai",
            paymentOption: data.paymentOption || "now",
            promoId: data.promoId,
            totalAmount: data.totalAmount,
            pricingType: data.pricingType || "hourly",
            note: data.note,
            tableId: data.tableId,
            location: data.location || "vip2",
        };

        const response = await vipBackendApi.post("/transaction", transactionData);
        const transactionId = response.data?.data?.id;

        logger.info("[VIP-1 API] Transaction created successfully", { id: transactionId });

        // Print receipt after successful transaction
        const roomName = data.location || "vip2";
        const hours = Math.floor(durationSeconds / 3600);
        const minutes = Math.floor((durationSeconds % 3600) / 60);
        const peiceHour = hours > 0 ? Math.round(data.totalAmount / (hours + minutes / 60)) : data.totalAmount;

        // printerService({
        //     cashierName: data.cashierName || "system",
        //     customerName: data.customerName || "Guest",
        //     peiceHour,
        //     runningTimeSeconds: durationSeconds,
        //     totalAmount: data.totalAmount,
        //     roomName,
        //     table: data.switch?.toString() || "",
        // });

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
 * Get table by id from VIP-1
 */
export const getTableById = async (
    tableId: string,
): Promise<Table | null> => {
    try {
        const response = await vipBackendApi.get(`/tables/${tableId}`);
        const table = response.data?.data;
        if (!table) {
            logger.warn("[VIP-1 API] No table found", { tableId });
            return null;
        }
        return table as Table;
    } catch (error: any) {
        logger.error("[VIP-1 API] Failed to get table", {
            error: error.response?.data || error.message,
            tableId,
        });
        return null;
    }
};

/**
 * Get all reservations from VIP-1
 */
export const getAllReservation = async (): Promise<Reservation[]> => {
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
