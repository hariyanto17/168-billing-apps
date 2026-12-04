import { Server } from "socket.io";
import { logger } from "./logger";
import {
  getRelayState,
  setRelayTimer,
  updateRelayState,
  withRelayLocks,
} from "./relayState";
import { sendRelay } from "./relayHardware";
import { saveStateToFile } from "./relayStatePersistence";
import { handleRelayOff } from "./transactionHelper";
import { scheduleAtDeadline } from "./relayScheduler";
import { markBillingSessionStopping } from "./billingPersistence";

type TimeoutHandlerDependencies = {
  sendRelay: typeof sendRelay;
  markBillingSessionStopping: typeof markBillingSessionStopping;
  handleRelayOff: typeof handleRelayOff;
  saveStateToFile: typeof saveStateToFile;
  now: () => number;
};

const defaultDependencies: TimeoutHandlerDependencies = {
  sendRelay,
  markBillingSessionStopping,
  handleRelayOff,
  saveStateToFile,
  now: Date.now,
};

export const scheduleRelayTimeout = (
  key: string,
  deadlineMs: number,
  broadcastFn: () => void,
  io: Server
): void => {
  const timer = scheduleAtDeadline(deadlineMs, () => {
    void handleRelayTimeout(key, broadcastFn, io);
  });
  setRelayTimer(key, timer);
};

export const createRelayTimeoutHandler = (
  dependencies: Partial<TimeoutHandlerDependencies> = {}
) => {
  const deps = { ...defaultDependencies, ...dependencies };

  return async (
    key: string,
    broadcastFn: () => void,
    io: Server
  ): Promise<void> => {
    const relay = getRelayState()[key];
    if (!relay?.on) return;

    const deadlineMs = relay.endTime?.getTime();
    if (deadlineMs !== undefined && deadlineMs > deps.now()) {
      scheduleRelayTimeout(key, deadlineMs, broadcastFn, io);
      return;
    }

    try {
      await deps.markBillingSessionStopping(key);
    } catch (error) {
      logger.error(
        `[Timeout] Could not mark billing session ${key} as stopping:`,
        error
      );
    }

    let hardwareSuccess = false;
    try {
      for (let attempt = 1; attempt <= 3 && !hardwareSuccess; attempt++) {
        try {
          await deps.sendRelay(relay.relay, false);
          hardwareSuccess = true;
        } catch (error) {
          logger.error(
            `[Timeout] Attempt ${attempt}/3 failed for relay ${key}:`,
            error
          );
          if (attempt < 3) {
            await new Promise((resolve) => setTimeout(resolve, 500));
          }
        }
      }

      if (!hardwareSuccess) {
        logger.error(
          `[Timeout] Relay ${key} could not be turned off after 3 attempts.`
        );
        scheduleRelayTimeout(key, deps.now() + 5000, broadcastFn, io);
      } else {
        updateRelayState(key, { on: false });
        try {
          await deps.handleRelayOff(key, relay.relay, relay.location, () => {
            deps.saveStateToFile();
            broadcastFn();
          });
        } catch (error) {
          logger.error(
            `[Timeout] Could not persist billing session for ${key}:`,
            error
          );
        }
      }
    } finally {
      deps.saveStateToFile();
      broadcastFn();
    }
  };
};

const handleRelayTimeoutUnlocked = createRelayTimeoutHandler();

export const handleRelayTimeout = (
  key: string,
  broadcastFn: () => void,
  io: Server
): Promise<void> =>
  withRelayLocks([key], () =>
    handleRelayTimeoutUnlocked(key, broadcastFn, io)
  );
