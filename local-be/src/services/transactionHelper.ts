import { logger } from "./logger";
import { getRelayState, resetRelay } from "./relayState";
import { completeBillingSession } from "./billingPersistence";

export const handleRelayOff = async (
  tableId: string,
  relayNumber: number,
  location: string
): Promise<void> => {
  const relayData = getRelayState()[tableId];
  if (!relayData?.startTime) {
    logger.warn(
      `[Relay] ${location} relay ${relayNumber} turned off without a recorded start time.`
    );
  }

  if (relayData?.billingSessionId) {
    await completeBillingSession(tableId);
  } else {
    logger.warn(
      `[Relay] ${location} relay ${relayNumber} has no persisted billing session.`
    );
  }

  resetRelay(tableId);
};
