import { logger } from "./logger";
import { getRelayState, resetRelay, withRelayLocks } from "./relayState";
import { completeBillingSession } from "./billingPersistence";

const FINALIZATION_RETRY_MS = 5000;
const MAX_FINALIZATION_RETRY_MS = 60000;

type CompleteSession = (tableId: string) => Promise<void>;
type RetryScheduler = (
  callback: () => Promise<void>,
  delayMs: number
) => NodeJS.Timeout;

export const createRelayOffHandler = (
  completeSession: CompleteSession = completeBillingSession,
  scheduleRetry: RetryScheduler = (callback, delayMs) =>
    setTimeout(() => {
      void callback();
    }, delayMs)
) => {
  const finalizationRetries = new Map<string, NodeJS.Timeout>();
  const retryAttempts = new Map<string, number>();

  const handleRelayOff = async (
    tableId: string,
    relayNumber: number,
    location: string,
    onRetryFinalized: () => void = () => undefined
  ): Promise<void> => {
    const relayData = getRelayState()[tableId];
    if (!relayData?.startTime) {
      logger.warn(
        `[Relay] ${location} relay ${relayNumber} turned off without a recorded start time.`
      );
    }

    if (relayData?.billingSessionId) {
      try {
        await completeSession(tableId);
        const retry = finalizationRetries.get(tableId);
        if (retry) clearTimeout(retry);
        finalizationRetries.delete(tableId);
        retryAttempts.delete(tableId);
      } catch (error) {
        if (!finalizationRetries.has(tableId)) {
          const attempts = (retryAttempts.get(tableId) ?? 0) + 1;
          retryAttempts.set(tableId, attempts);
          const delay = Math.min(
            MAX_FINALIZATION_RETRY_MS,
            FINALIZATION_RETRY_MS * 2 ** Math.min(attempts - 1, 5)
          );
          const timer = scheduleRetry(async () => {
            finalizationRetries.delete(tableId);
            try {
              await withRelayLocks([tableId], () =>
                handleRelayOff(
                  tableId,
                  relayNumber,
                  location,
                  onRetryFinalized
                )
              );
              onRetryFinalized();
            } catch (retryError) {
              logger.error(
                `[Relay] Billing finalization retry failed for ${tableId}:`,
                retryError
              );
            }
          }, delay);
          finalizationRetries.set(tableId, timer);
        }
        throw error;
      }
    } else {
      logger.warn(
        `[Relay] ${location} relay ${relayNumber} has no persisted billing session.`
      );
    }

    resetRelay(tableId);
  };

  return handleRelayOff;
};

export const handleRelayOff = createRelayOffHandler();
