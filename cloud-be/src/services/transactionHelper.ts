import { logger } from "./logger";
import { getRelayState, resetRelay } from "./relayState";

export const handleRelayOff = async (
  tableId: string,
  relayNumber: number
): Promise<void> => {
  const relayData = getRelayState()[tableId];
  if (!relayData?.startTime) {
    logger.warn(
      `[Relay] Relay ${relayNumber} for table ${tableId} turned off without a recorded start time.`
    );
  }

  resetRelay(tableId);
};
