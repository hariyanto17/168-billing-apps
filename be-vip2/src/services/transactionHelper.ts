import {
    MIN_BILLABLE_MINUTES,
    MIN_TRANSACTION_AMOUNT
} from "../config/constants";
import { logger } from "./logger";
import { calculateFinalPayment } from "./priceCalculator";
import { getRelayState, resetRelay } from "./relayState";
import { saveTransaction } from "./vip1ApiService";

interface RelayData {
    cashierName?: string;
    customerName: string | null;
    relay: number;
    startTime?: Date | string | number;
    endTime?: Date | null;
    paymentType: string;
    paymentOption: string;
    location: string;
    promoId?: string | null;
    selectedPromoId?: string | null;
    promos?: any[];
    tableId?: string;
}

/**
 * Helper function to calculate and save transaction from relay data
 */
export const calculateAndSaveTransaction = async (
    relayData: RelayData,
    tableId: string,
    locationName: string
): Promise<void> => {
    if (!relayData.startTime) {
        logger.warn(
            `[Transaction] ${locationName} relay off event but no startTime in state. Skipping transaction.`
        );
        return;
    }

    // Backend makes endTime when OFF is received
    const endTime = new Date();

    // Helper to get timestamp from startTime (handles Date, string, or number)
    let startTimeMs: number;
    let startTimeDate: Date;

    if (typeof relayData.startTime === 'number') {
        startTimeMs = relayData.startTime;
        startTimeDate = new Date(relayData.startTime);
    } else if (typeof relayData.startTime === 'string') {
        startTimeMs = Date.parse(relayData.startTime);
        startTimeDate = new Date(relayData.startTime);
    } else if (relayData.startTime instanceof Date) {
        startTimeMs = relayData.startTime.getTime();
        startTimeDate = relayData.startTime;
    } else {
        logger.warn(`[Transaction] Unknown startTime type for relay ${tableId}, using current time`);
        startTimeMs = Date.now();
        startTimeDate = new Date();
    }

    const runningTimeSeconds = Math.round(
        (endTime.getTime() - startTimeMs) / 1000,
    );

    const paymentDetails = calculateFinalPayment(
        relayData,
        runningTimeSeconds,
    );

    // Get promoId from either selectedPromoId (from frontend) or promoId
    const activePromoId = relayData.selectedPromoId || relayData.promoId || null;
    const promos = relayData.promos || [];

    // Find the promo to get its price
    const selectedPromo = activePromoId ? promos.find((p: any) => p.id === activePromoId) : null;
    const promoPrice = selectedPromo ? selectedPromo.price : 0;

    // Ensure computed amount is valid and not zero
    const computedAmount = Number.isFinite(Number(paymentDetails.amount))
        ? Number(paymentDetails.amount)
        : 0;

    // Use promo price if selected, otherwise use calculated price
    const finalAmount = selectedPromo ? promoPrice : (
        runningTimeSeconds >= MIN_BILLABLE_MINUTES * 60
            ? Math.max(computedAmount, MIN_TRANSACTION_AMOUNT)
            : computedAmount
    );

    const dataToSave = {
        cashierName: relayData.cashierName || '',
        customerName: relayData.customerName,
        switch: relayData.relay,
        startTime: startTimeDate,
        endTime: endTime,
        durationSeconds: runningTimeSeconds,
        paymentType: relayData.paymentType as 'tunai' | 'qris' | 'bb',
        paymentOption: relayData.paymentOption as 'now' | 'later',
        pricingType: activePromoId ? 'promo' : 'hourly',
        location: relayData.location as 'ps' | 'vip1' | 'vip2',
        promoId: activePromoId,
        tableId: relayData.tableId ?? tableId,
        totalAmount: finalAmount,
    } as any;

    await saveTransaction(dataToSave);
};

/**
 * Handle relay turned off - calculates and saves transaction
 */
export const handleRelayOff = async (
    tableId: string,
    relayNumber: number,
    location: string
): Promise<void> => {
    const allRelayState = getRelayState();
    const relayData = allRelayState[tableId];

    if (relayData && relayData.startTime) {
        const locationName = location === "ps" ? "PS" :
            location === "vip1" ? "VIP-1" :
                "VIP-2";

        await calculateAndSaveTransaction(relayData, tableId, locationName);
    } else {
        logger.warn(
            `[Transaction] ${location} relay ${relayNumber} off event but no startTime in state. Skipping transaction.`,
        );
    }

    resetRelay(tableId);
};
