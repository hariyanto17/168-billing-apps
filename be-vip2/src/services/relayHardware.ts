import {
    BROKEN_RELAY_1,
    BROKEN_RELAY_2,
    BROKEN_RELAY_3,
    BROKEN_RELAY_4,
    BROKEN_RELAY_5,
    BROKEN_RELAY_6,
    BROKEN_RELAY_7,
    BROKEN_RELAY_8,
    RELAY_COUNT,
} from "../config/constants";
import { getSerialPort } from "../config/serial";
import { logger } from "./logger";
import { mode } from "../config/constants";

/**
 * Hardware Control Module
 * Handles direct communication with relay hardware via serial port
 */

export const sendRelay = (relayNumber: number, on: boolean): Promise<void> => {
    return new Promise((resolve, reject) => {
        // Skip hardware commands in development mode
        if (mode === "development") {
            logger.info(`[Relay] 🔧 Development mode - mock relay ${relayNumber} ${on ? 'ON' : 'OFF'}`);
            return resolve();
        }

        const port = getSerialPort();

        if (!port || !port.isOpen) {
            logger.error(`[Hardware] Serial port tidak terbuka untuk relay ${relayNumber}`);
            return reject(new Error("Perintah gagal: Serial port tidak terbuka."));
        }

        if (relayNumber < 1 || relayNumber > RELAY_COUNT) {
            return reject(new Error(`Nomor relay harus 1..${RELAY_COUNT}`));
        }

        const brokenRelays = [
            BROKEN_RELAY_1,
            BROKEN_RELAY_2,
            BROKEN_RELAY_3,
            BROKEN_RELAY_4,
            BROKEN_RELAY_5,
            BROKEN_RELAY_6,
            BROKEN_RELAY_7,
            BROKEN_RELAY_8,
        ];

        let targetRelay = relayNumber;
        if (brokenRelays[relayNumber - 1]) {
            targetRelay = relayNumber + RELAY_COUNT;
            logger.info(`[Hardware] Relay ${relayNumber} rusak, switch ke ${targetRelay}`);
        }

        const cmd = `R${targetRelay}_${on ? "ON" : "OFF"}\n`;
        logger.info(`[Hardware] Mengirim perintah: ${cmd.trim()}`);

        port.write(cmd, (err: Error | null | undefined) => {
            if (err) {
                logger.error("[Hardware] port.write callback error:", err);
                return reject(err);
            }
            logger.info("[Hardware] port.write berhasil.");
            resolve();
        });
    });
};
