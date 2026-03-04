// backend/src/services/vip1RelayApi.ts
import vipBackendApi from "../utils/axios";
import { logger } from "./logger";

/**
 * Control relay on VIP-1 server via API
 * VIP-2 handles all timers locally, so we only need to send relay number and on/off
 */
export const controlVip1Relay = async (
  relayNumber: number,
  on: boolean,
): Promise<{ success: boolean; message?: string }> => {
  try {
    // Note: vipBackendApi baseURL already includes /api, so use /relay/control
    const response = await vipBackendApi.post("/relay/control", {
      relay: relayNumber,
      on: on,
    });

    logger.info(`VIP-1 relay ${relayNumber} turned ${on ? 'ON' : 'OFF'} successfully`);

    return { success: true, message: response.data.message };
  } catch (error) {
    logger.error(`Error controlling VIP-1 relay ${relayNumber}:`, error);
    return {
      success: false,
      message: `Failed to control VIP-1 relay: ${error instanceof Error ? error.message : "Unknown error"}`,
    };
  }
};
