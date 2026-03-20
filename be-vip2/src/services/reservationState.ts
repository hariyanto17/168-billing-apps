/**
 * Reservation State Service
 * Manages reservation data in memory (like relay state)
 */
import { logger } from "./logger";
import { getActiveReservations } from "./reservationService";
import { getTableById, deleteReservationById } from "./vip1ApiService";
import { controlVip1Relay } from "./vip1RelayApi";
import { controlPsRelay } from "./psRelayApi";
import { getRelayState, updateRelayState, setRelayTimer } from "./relayState";
import { sendRelay } from "./relayHardware";
import { handleRelayTimeout } from "./relayTimeout";
import { Server } from "socket.io";

interface ReservationState {
    id: string;
    customerName: string;
    tableId: string;
    startTime: number; // hour 0-23
    totalHours: number;
    autoTurnOn: boolean;
    createBy: string;
    location: string;
    status: string;
    fetchedAt: number; // timestamp when fetched from VIP-1
    paymentOption?: 'now' | 'later';
}

// In-memory reservation state
let reservationState: Map<string, ReservationState> = new Map();

/**
 * Get all reservations from memory
 */
export const getReservations = (): ReservationState[] => {
    return Array.from(reservationState.values());
};

/**
 * Get a single reservation by ID
 */
export const getReservationById = (id: string): ReservationState | undefined => {
    return reservationState.get(id);
};

/**
 * Fetch reservations from VIP-1 and store in memory
 */
export const fetchAndStoreReservations = async (): Promise<void> => {
    try {
        logger.info("[ReservationState] Fetching reservations from VIP-1...");
        const reservations = await getActiveReservations();
        if (!reservations || reservations.length === 0) {
            logger.info("[ReservationState] No active reservations found");
            // Clear all reservations from memory if none found
            reservationState.clear();
            return;
        }

        // Clear old state and add new reservations
        reservationState.clear();

        for (const res of reservations) {
            const resAny = res as any;
            const reservation: ReservationState = {
                id: res.id,
                customerName: res.customerName,
                tableId: res.tableId,
                startTime: typeof res.startTime === 'number' ? res.startTime : parseInt(String(res.startTime), 10),
                totalHours: res.totalHours,
                autoTurnOn: resAny.autoTurnOn === true || resAny.autoTurnOn === 'true' || resAny.autoTurnOn === '1' || resAny.autoTurnOn === 1,
                createBy: res.createBy,
                location: resAny.location || 'vip1',
                status: res.status,
                fetchedAt: Date.now(),
                paymentOption: "later", // Default to "later" for now, can be updated when processing payment
            };

            reservationState.set(res.id, reservation);
            logger.info(`[ReservationState] Stored reservation: ${res.id} - ${res.customerName} at ${reservation.startTime}:00 (autoTurnOn: ${reservation.autoTurnOn})`);
        }

        logger.info(`[ReservationState] Total reservations in memory: ${reservationState.size}`);
    } catch (error) {
        logger.error("[ReservationState] Error fetching reservations:", error);
    }
};

/**
 * Check if any reservation needs auto turn-on
 * Called from broadcast loop
 */
export const checkAndAutoTurnOnReservations = async (
    broadcastFn?: () => void,
    io?: Server
): Promise<void> => {
    try {
        const now = new Date();
        const currentHour = now.getHours();
        const currentMinutes = now.getMinutes();
        const currentTime = now.getTime();

        const relayState = getRelayState();
        const reservations = getReservations();

        logger.info(`[ReservationState] Checking reservations at ${currentHour}:${currentMinutes}, total: ${reservations.length}`);

        if (reservations.length === 0) {
            return;
        }

        for (const res of reservations) {
            // Skip if autoTurnOn is not enabled
            if (!res.autoTurnOn) {
                logger.info(`[ReservationState] Skipping reservation ${res.id} - autoTurnOn is false`);
                continue;
            }

            // Check if current time is within the reservation hour window
            // Allow turning on from minute 0 to minute 59 of the reservation hour
            if (res.startTime !== currentHour) {
                logger.info(`[ReservationState] Skipping reservation ${res.id} - hour mismatch (reservation: ${res.startTime}, current: ${currentHour})`);
                continue;
            }

            logger.info(`[ReservationState] Reservation ${res.id} passed initial checks - customer: ${res.customerName}, location: ${res.location}`);

            // Get table info
            const tableInfo = await getTableById(res.tableId);
            if (!tableInfo) {
                logger.warn(`[ReservationState] Table not found: ${res.tableId}`);
                continue;
            }

            const tableAny = tableInfo as any;
            // Use the reservation's tableId directly - don't override with table's id
            const tableId = res.tableId;
            const switchNum = tableAny.switch;

            // Get pricing tiers from table
            const pricingTiers = (tableAny.tablePricingTiers || []).map((t: any) => ({
                from: `${t.pricingTier.fromHour}:00`,
                to: `${t.pricingTier.toHour}:00`,
                price: t.pricingTier.price,
                id: t.pricingTier.id,
                name: t.pricingTier.name,
            })) || [];

            logger.info(`[ReservationState] Converted pricingTiers:`, pricingTiers);

            // Check if relay is already ON
            const existingRelay = relayState[tableId];
            if (existingRelay && existingRelay.on && existingRelay.endTime) {
                const endTime = existingRelay.endTime.getTime();
                // If endTime is in the future, relay is already active - delete reservation without doing anything
                if (endTime > currentTime) {
                    logger.info(`[ReservationState] Table ${tableId} already active until ${new Date(endTime).toISOString()}, customer: ${existingRelay.customerName}. Deleting reservation without action.`);
                    // Delete reservation from VIP-1 and memory
                    try {
                        await deleteReservationById(res.id);
                        reservationState.delete(res.id);
                        logger.info(`[ReservationState] Deleted reservation ${res.id} - relay already active`);
                    } catch (deleteErr) {
                        logger.error(`[ReservationState] Failed to delete reservation ${res.id}:`, deleteErr);
                    }
                    continue;
                }
            }

            logger.info(`[ReservationState] Auto turning on table ${tableId} for reservation: ${res.customerName} at ${currentHour}:${currentMinutes}, location: ${res.location}`);

            // Calculate duration in milliseconds
            const durationMs = res.totalHours * 60 * 60 * 1000;

            // Route based on location
            let result: { success: boolean; message?: string };

            if (res.location === 'vip1' || res.location === 'ps') {
                // Call VIP-1 or PS API to turn on relay
                const relayApi = res.location === 'ps' ? controlPsRelay : controlVip1Relay;
                result = await relayApi(switchNum, true);

                // Also update local relay state in VIP-2 so we can track the timer
                if (result.success) {
                    updateRelayState(tableId, {
                        on: true,
                        customerName: res.customerName,
                        startTime: new Date(),
                        endTime: new Date(Date.now() + durationMs),
                        relay: switchNum,
                        location: res.location as any,
                        pricingTiers: pricingTiers,
                        promos: [],
                        cashierName: res.createBy, // Use createBy as cashierName
                    });
                    logger.info(`[ReservationState] Updated local relay state for ${res.location} table ${tableId}`);
                }
            } else {
                // Handle locally for VIP-2 (or other locations like vip2, ps)
                try {
                    // Turn on relay locally
                    logger.info(`[ReservationState] Turning on relay locally for table ${tableId}, switch: ${switchNum}`);
                    await sendRelay(switchNum, true);

                    // Update relay state
                    updateRelayState(tableId, {
                        on: true,
                        customerName: res.customerName,
                        startTime: new Date(),
                        endTime: new Date(Date.now() + durationMs),
                        relay: switchNum,
                        location: res.location as any,
                        pricingTiers: pricingTiers,
                        promos: [],
                        cashierName: res.createBy, // Use createBy as cashierName
                    });

                    result = { success: true, message: 'Relay turned on locally' };
                } catch (err: any) {
                    result = { success: false, message: err.message };
                }
            }

            if (result.success) {
                logger.info(`[ReservationState] Successfully auto-turned on table ${tableId}`);

                // Set timer to auto-turn off after totalHours
                if (broadcastFn && io) {
                    const delay = durationMs;
                    const timer = setTimeout(() => {
                        handleRelayTimeout(tableId, broadcastFn, io);
                    }, delay);
                    setRelayTimer(tableId, timer);
                    logger.info(`[ReservationState] Set timer to turn off table ${tableId} after ${res.totalHours} hour(s)`);
                }

                // Delete reservation from VIP-1
                try {
                    await deleteReservationById(res.id);
                    // Remove from memory
                    reservationState.delete(res.id);
                    logger.info(`[ReservationState] Deleted reservation ${res.id} from VIP-1 and memory`);
                } catch (deleteErr) {
                    logger.error(`[ReservationState] Failed to delete reservation ${res.id}:`, deleteErr);
                }
            } else {
                logger.error(`[ReservationState] Failed to auto-turn on table ${tableId}:`, result.message);
            }
        }
    } catch (error) {
        logger.error("[ReservationState] Error in checkAndAutoTurnOnReservations:", error);
    }
};
