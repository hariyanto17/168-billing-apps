import { Server } from "socket.io";
import {
    MIN_BILLABLE_MINUTES,
    MIN_TRANSACTION_AMOUNT,
} from "../config/constants";
import { logger } from "./logger";
import { calculateFinalPayment } from "./priceCalculator";
import { getRelayState, resetRelay } from "./relayState";
import { saveTransaction } from "./vip1ApiService";
import { controlVip1Relay } from "./vip1RelayApi";
import { controlPsRelay } from "./psRelayApi";
import { sendRelay } from "./relayHardware";
import { saveStateToFile } from "./relayStatePersistence";

/**
 * Timeout Handler Module
 * Handles relay timeout events and transaction completion
 */

export const handleRelayTimeout = async (
    key: string,
    broadcastFn: () => void,
    io: Server,
): Promise<void> => {
    try {
        const relayState = getRelayState();
        const relay = relayState[key];
        if (!relay) return;
        const { relay: relayNumber } = relay;

        logger.info(`[Timeout] Relay ${key} timeout triggered, attempting to turn OFF...`);

        // Check if this is a VIP-1 or PS relay - if so, call respective API instead of local hardware
        const relayLocation = relay.location || 'vip2';
        let hardwareSuccess = false;

        if (relayLocation === 'vip1') {
            // Call VIP-1 API to turn off relay
            logger.info(`[Timeout] VIP-1 relay detected, calling VIP-1 API to turn OFF relay ${relayNumber}`);
            const result = await controlVip1Relay(relayNumber, false);
            hardwareSuccess = result.success;
            if (hardwareSuccess) {
                logger.info(`[Timeout] VIP-1 relay ${relayNumber} berhasil dimatikan via API`);
            } else {
                logger.error(`[Timeout] Gagal mematikan VIP-1 relay ${relayNumber}: ${result.message}`);
            }
        } else if (relayLocation === 'ps') {
            // Call PS API to turn off relay
            logger.info(`[Timeout] PS relay detected, calling PS API to turn OFF relay ${relayNumber}`);
            const result = await controlPsRelay(relayNumber, false);
            hardwareSuccess = result.success;
            if (hardwareSuccess) {
                logger.info(`[Timeout] PS relay ${relayNumber} berhasil dimatikan via API`);
            } else {
                logger.error(`[Timeout] Gagal mematikan PS relay ${relayNumber}: ${result.message}`);
            }
        } else {
            // Local VIP-2 relay - use local hardware
            let retryCount = 0;
            while (retryCount < 3 && !hardwareSuccess) {
                try {
                    await sendRelay(relayNumber, false);
                    hardwareSuccess = true;
                    logger.info(`[Timeout] Relay ${key} berhasil dimatikan`);
                } catch (err: unknown) {
                    retryCount++;
                    const errorMessage = err instanceof Error ? err.message : String(err);
                    logger.error(`[Timeout] Retry ${retryCount}/3 - Gagal mematikan relay ${key}: ${errorMessage}`);
                    if (retryCount < 3) {
                        await new Promise(resolve => setTimeout(resolve, 500));
                    }
                }
            }
        }

        if (!hardwareSuccess) {
            logger.error(`[Timeout] CRITICAL - Relay ${key} gagal dimatikan setelah 3x retry. State akan di-reset tapi hardware mungkin masih ON!`);
        }

        if (relay && relay.startTime) {
            let startTimeNum: number;
            if (typeof relay.startTime === 'number') {
                startTimeNum = relay.startTime;
            } else if (typeof relay.startTime === 'string') {
                startTimeNum = Number.isNaN(Number(relay.startTime)) ? Date.parse(relay.startTime) : Number(relay.startTime);
            } else if (relay.startTime instanceof Date) {
                startTimeNum = relay.startTime.getTime();
            } else {
                logger.warn(`[Timeout] Unknown startTime type for relay ${key}:`, typeof relay.startTime);
                startTimeNum = Date.now();
            }

            const runningTimeSeconds = Math.round((Date.now() - startTimeNum) / 1000);
            const paymentDetails = calculateFinalPayment(relay, runningTimeSeconds);

            const computedAmount = Number.isFinite(Number(paymentDetails.amount))
                ? Number(paymentDetails.amount)
                : 0;

            const activePromoId = (relay as Record<string, unknown>).selectedPromoId as string | null || relay.promoId || null;
            const promos = relay.promos || [];
            const selectedPromo = activePromoId ? promos.find((p) => p.id === activePromoId) : null;
            const promoPrice = selectedPromo ? selectedPromo.price : 0;

            const finalAmount = selectedPromo ? promoPrice : (
                runningTimeSeconds >= MIN_BILLABLE_MINUTES * 60
                    ? Math.max(computedAmount, MIN_TRANSACTION_AMOUNT)
                    : computedAmount
            );

            const dataToSave = {
                customerName: relay.customerName || '',
                switch: relay.relay,
                startTime: relay.startTime,
                endTime: new Date(),
                paymentType: relay.paymentType,
                paymentOption: relay.paymentOption,
                tableId: relay.tableId ?? key,
                totalAmount: finalAmount,
                promoId: activePromoId || undefined,
                pricingType: activePromoId ? 'promo' : 'hourly',
                cashierName: relay.cashierName,
                durationSeconds: runningTimeSeconds,
                location: relay.location,
            };

            await saveTransaction(dataToSave);
            resetRelay(key);
        }

        saveStateToFile();
        broadcastFn();
    } catch (err) {
        logger.error(`!!! Error handling relay ${key} timeout:`, (err as Error).message);
    }
};
