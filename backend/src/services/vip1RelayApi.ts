// backend/src/services/vip1RelayApi.ts
import vipBackendApi from "../utils/axios";
import { logger } from "./logger";

interface ControlRelayPayload {
  relay: number;
  on: boolean;
  duration?: number;
  customerName?: string;
  paymentType?: string;
  transactionType?: string;
  createBy?: string;
  paymentOption?: string;
  pricingTiers?: any;
  promos?: any;
  selectedPromoId?: string | null;
  tableId?: string;
  isExtension?: boolean;
  previousTransactionId?: string;
}

/**
 * Control relay on VIP-1 server via API
 * This is called from Backend-VIP2 when user controls VIP-1 relays
 */
export const controlVip1Relay = async (
  payload: ControlRelayPayload,
): Promise<{ success: boolean; message?: string }> => {
  try {
    const response = await vipBackendApi.post("/api/relay/control", {
      relay: payload.relay,
      on: payload.on,
      duration: payload.duration,
      customerName: payload.customerName,
      paymentType: payload.paymentType,
      transactionType: payload.transactionType,
      createBy: payload.createBy,
      paymentOption: payload.paymentOption,
      pricingTiers: payload.pricingTiers,
      promos: payload.promos,
      selectedPromoId: payload.selectedPromoId,
      tableId: payload.tableId,
      isExtension: payload.isExtension,
      previousTransactionId: payload.previousTransactionId,
    });

    logger.info(`VIP-1 relay ${payload.relay} controlled successfully`, {
      relay: payload.relay,
      on: payload.on,
      duration: payload.duration,
    });

    return { success: true, message: response.data.message };
  } catch (error) {
    logger.error(`Error controlling VIP-1 relay ${payload.relay}:`, error);
    return {
      success: false,
      message: `Failed to control VIP-1 relay: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    };
  }
};

/**
 * Turn off VIP-1 relay immediately
 */
export const turnOffVip1Relay = async (
  relayNumber: number,
): Promise<{ success: boolean; message?: string }> => {
  try {
    const response = await vipBackendApi.post("/api/relay/control", {
      relay: relayNumber,
      on: false,
      duration: 0,
    });

    logger.info(`VIP-1 relay ${relayNumber} turned off successfully`);
    return { success: true, message: response.data.message };
  } catch (error) {
    logger.error(`Error turning off VIP-1 relay ${relayNumber}:`, error);
    return {
      success: false,
      message: `Failed to turn off VIP-1 relay: ${
        error instanceof Error ? error.message : "Unknown error"
      }`,
    };
  }
};
