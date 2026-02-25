// backend/src/services/psRelayApi.ts
import axios from "axios";
import { logger } from "./logger";

const PS_BACKEND_URL = process.env.PS_BACKEND_URL || "http://localhost:3003";

/**
 * Control relay on PS server via API
 * VIP-2 handles all timers locally, so we only need to send relay number and on/off
 */
export const controlPsRelay = async (
    relayNumber: number,
    on: boolean,
): Promise<{ success: boolean; message?: string }> => {
    try {
        const response = await axios.post(`${PS_BACKEND_URL}/api/relay/control`, {
            relay: relayNumber,
            on: on,
        });

        logger.info(`PS relay ${relayNumber} turned ${on ? 'ON' : 'OFF'} successfully`);

        return { success: true, message: response.data.message };
    } catch (error) {
        logger.error(`Error controlling PS relay ${relayNumber}:`, error);
        return {
            success: false,
            message: `Failed to control PS relay: ${error instanceof Error ? error.message : "Unknown error"}`,
        };
    }
};
