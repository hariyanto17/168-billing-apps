import fs from "fs";
import path from "path";
import { Server } from "socket.io";
import { STATE_FILE } from "../config/constants";
import { logger } from "./logger";
import {
    getRelayState,
    resetRelay,
    setRelayTimer,
    updateRelayState,
} from "./relayState";
import { sendRelay } from "./relayHardware";
import { handleRelayTimeout } from "./relayTimeout";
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
    io: Server,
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
                    endTime: getSafeDate(savedState[key].endTime),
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
                });

                // Recovery: jika ada relay yang masih ON setelah crash
                if (savedState[key].on && savedState[key].endTime) {
                    const now = Date.now();
                    const remaining = new Date(savedState[key].endTime).getTime() - now;

                    if (remaining > 0) {
                        logger.info(`[State] Relay ${key} masih aktif. Sisa waktu: ${Math.round(remaining / 1000)}s`);

                        // Nyalakan relay hardware secara fisik
                        sendRelay(relayNumber, true)
                            .then(() => {
                                logger.info(`[State] Relay ${key} berhasil dinyalakan kembali setelah recovery`);
                            })
                            .catch((err) => {
                                logger.error(`[State] Gagal menyalakan relay ${key} setelah recovery: ${err.message}`);
                            });

                        // Set timer kembali dengan sisa waktu
                        const timer = setTimeout(() => {
                            handleRelayTimeout(key, broadcastFn, io);
                        }, remaining);

                        setRelayTimer(key, timer);
                    } else {
                        // Waktu sudah habis, matikan relay
                        logger.info(`[State] Relay ${key} waktu habis setelah crash, matikan.`);

                        // Pastikan relay hardware mati
                        sendRelay(relayNumber, false)
                            .then(() => {
                                logger.info(`[State] Relay ${key} berhasil dimatikan (waktu habis)`);
                            })
                            .catch((err) => {
                                logger.error(`[State] Gagal mematikan relay ${key}: ${err.message}`);
                            });

                        resetRelay(key);
                    }
                }
            }
        }

        // Broadcast state setelah recovery untuk update frontend
        broadcastFn();
    } catch (err) {
        logger.error("[State] Gagal load file state:", (err as Error).message);
    }
};
