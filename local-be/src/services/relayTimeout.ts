import { Server } from "socket.io";
import { logger } from "./logger";
import { getRelayState, resetRelay } from "./relayState";
import { sendRelay } from "./relayHardware";
import { saveStateToFile } from "./relayStatePersistence";
import { handleRelayOff } from "./transactionHelper";
import { updateRelayState } from "./relayState";

export const handleRelayTimeout = async (
  key: string,
  broadcastFn: () => void,
  _io: Server
): Promise<void> => {
  const relay = getRelayState()[key];
  if (!relay) return;

  let hardwareSuccess = false;
  try {
    for (let attempt = 1; attempt <= 3 && !hardwareSuccess; attempt++) {
      try {
        await sendRelay(relay.relay, false);
        hardwareSuccess = true;
      } catch (error) {
        logger.error(`[Timeout] Attempt ${attempt}/3 failed for relay ${key}:`, error);
        if (attempt < 3) {
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }
    }

    if (!hardwareSuccess) {
      logger.error(`[Timeout] Relay ${key} could not be turned off after 3 attempts.`);
      resetRelay(key);
    } else {
      updateRelayState(key, { on: false });
      try {
        await handleRelayOff(key, relay.relay, relay.location);
      } catch (error) {
        logger.error(`[Timeout] Could not persist billing session for ${key}:`, error);
      }
    }
  } finally {
    saveStateToFile();
    broadcastFn();
  }
};
