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

const BROKEN_RELAYS = [
    BROKEN_RELAY_1,
    BROKEN_RELAY_2,
    BROKEN_RELAY_3,
    BROKEN_RELAY_4,
    BROKEN_RELAY_5,
    BROKEN_RELAY_6,
    BROKEN_RELAY_7,
    BROKEN_RELAY_8,
];

/**
 * Wait for serial port to become available with retry
 */
const waitForSerialPort = async (relayNumber: number): Promise<import("serialport").SerialPort> => {
    const port = getSerialPort();
    if (port && port.isOpen) {
        return port;
    }

    logger.info(`[Hardware] Serial port belum terbuka untuk relay ${relayNumber}, menunggu...`);

    // Retry every 500ms for up to 10 seconds
    for (let i = 0; i < 20; i++) {
        await new Promise(resolve => setTimeout(resolve, 500));
        const retryPort = getSerialPort();
        if (retryPort && retryPort.isOpen) {
            logger.info(`[Hardware] Serial port terbuka setelah ${(i + 1) * 500}ms, melanjutkan relay ${relayNumber}`);
            return retryPort;
        }
    }

    throw new Error("Serial port tidak terbuka setelah menunggu 10 detik.");
};

export const sendRelay = (relayNumber: number, on: boolean): Promise<void> => {
    return new Promise(async (resolve, reject) => {
        // Skip hardware commands in development mode
        if (mode === "development") {
            logger.info(`[Relay] 🔧 Development mode - mock relay ${relayNumber} ${on ? 'ON' : 'OFF'}`);
            return resolve();
        }

        // Wait for serial port to be ready
        let port;
        try {
            port = await waitForSerialPort(relayNumber);
        } catch (err) {
            return reject(err);
        }

        if (relayNumber < 1 || relayNumber > RELAY_COUNT) {
            return reject(new Error(`Nomor relay harus 1..${RELAY_COUNT}`));
        }

        let targetRelay = relayNumber;
        if (BROKEN_RELAYS[relayNumber - 1]) {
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
