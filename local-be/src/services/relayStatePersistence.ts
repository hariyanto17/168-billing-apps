import fs from "fs";
import path from "path";
import { Server } from "socket.io";
import { STATE_FILE } from "../config/constants";
import { logger } from "./logger";
import { getRelayState, updateRelayState } from "./relayState";
import { getSafeDate } from "../../../shared/utils/getSafeDate";

/**
 * State Persistence Module
 * Handles saving and loading relay state to/from file
 */

export const saveStateToFile = (): void => {
    try {
        const dataDir = path.dirname(STATE_FILE);
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }

        const relayState = getRelayState();
        const serializableState = relayState;
        const tempFile = STATE_FILE + ".tmp";
        fs.writeFileSync(tempFile, JSON.stringify(serializableState, null, 2));
        fs.renameSync(tempFile, STATE_FILE);
    } catch (err) {
        logger.error("[State] Gagal simpan file state:", (err as Error).message);
    }
};

export const loadStateFromFile = (
    broadcastFn: () => void,
    _io: Server,
): void => {
    try {
        if (!fs.existsSync(STATE_FILE)) {
            return;
        }

        const savedState = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));

        for (const key in savedState) {
            if (savedState[key]) {
                if (savedState[key].location !== "vip2") {
                    logger.warn(`[State] Skipping non-VIP-2 relay ${key}`);
                    continue;
                }

                const relayNumber = savedState[key].relay;
                if (!relayNumber) continue;

                updateRelayState(key, {
                    on: savedState[key].on,
                    endTime: savedState[key].endTime == null
                        ? null
                        : getSafeDate(savedState[key].endTime),
                    startTime: getSafeDate(savedState[key].startTime),
                    pricingTiers: savedState[key].pricingTiers || [],
                    promos: savedState[key].promos || [],
                    customerName: savedState[key].customerName,
                    tableId: savedState[key].tableId,
                    relay: savedState[key].relay,
                    location: savedState[key].location,
                    promoId: savedState[key].promoId,
                    paymentType: savedState[key].paymentType,
                    paymentOption: savedState[key].paymentOption,
                    cashierName: savedState[key].cashierName,
                    billingSessionId: savedState[key].billingSessionId,
                    billingTimezone: savedState[key].billingTimezone,
                });
            }
        }

        // Broadcast state setelah recovery untuk update frontend
        broadcastFn();
    } catch (err) {
        logger.error("[State] Gagal load file state:", (err as Error).message);
    }
};
