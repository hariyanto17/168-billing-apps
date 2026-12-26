import { RelayData } from "@shared-types/index";
import { getSafeDate } from "../../../shared/utils/getSafeDate";
import { Server } from "socket.io";
import { logger } from "./logger";
import {
  clearRelayTimer,
  getRelayState,
  resetRelay,
  updateRelayState,
  withRelayLocks,
} from "./relayState";
import { sendRelay } from "./relayHardware";
import { transferBillingSession } from "./billingPersistence";
import { saveStateToFile } from "./relayStatePersistence";
import { scheduleRelayTimeout } from "./relayTimeout";

const HARDWARE_RETRY_DELAY_MS = 500;
const MAX_HARDWARE_ATTEMPTS = 3;
type RelaySnapshot = Omit<RelayData, "timer">;

type RelayTransferDependencies = {
  getRelayState: typeof getRelayState;
  withRelayLocks: typeof withRelayLocks;
  sendRelay: typeof sendRelay;
  transferBillingSession: typeof transferBillingSession;
  updateRelayState: typeof updateRelayState;
  resetRelay: typeof resetRelay;
  clearRelayTimer: typeof clearRelayTimer;
  scheduleRelayTimeout: typeof scheduleRelayTimeout;
  saveStateToFile: typeof saveStateToFile;
  now: () => Date;
  delay: (milliseconds: number) => Promise<void>;
};

const defaultDependencies: RelayTransferDependencies = {
  getRelayState,
  withRelayLocks,
  sendRelay,
  transferBillingSession,
  updateRelayState,
  resetRelay,
  clearRelayTimer,
  scheduleRelayTimeout,
  saveStateToFile,
  now: () => new Date(),
  delay: (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds)),
};

export class RelayTransferError extends Error {
  constructor(
    message: string,
    public readonly userMessage: string = message
  ) {
    super(message);
    this.name = "RelayTransferError";
  }
}

const sendRelayWithRetries = async (
  relayNumber: number,
  on: boolean,
  send: RelayTransferDependencies["sendRelay"],
  delay: RelayTransferDependencies["delay"]
): Promise<void> => {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_HARDWARE_ATTEMPTS; attempt += 1) {
    try {
      await send(relayNumber, on);
      return;
    } catch (error) {
      lastError = error;
      if (attempt < MAX_HARDWARE_ATTEMPTS) {
        await delay(HARDWARE_RETRY_DELAY_MS);
      }
    }
  }
  throw lastError;
};

export const createRelayTransfer = (
  dependencies: Partial<RelayTransferDependencies> = {}
) => {
  const deps = { ...defaultDependencies, ...dependencies };

  return async (
    fromTableId: string,
    toTableId: string,
    broadcastFn: () => void,
    io: Server
  ): Promise<void> =>
    deps.withRelayLocks([fromTableId, toTableId], async () => {
      if (fromTableId === toTableId) {
        throw new RelayTransferError("Source and destination tables must differ.");
      }

      const state = deps.getRelayState();
      const source = state[fromTableId];
      const destination = state[toTableId];
      if (!source?.on || !source.billingSessionId) {
        throw new RelayTransferError(
          "The source table has no active billing session.",
          "Bill aktif tidak ditemukan di meja asal. Tidak ada perubahan yang dilakukan."
        );
      }
      if (!destination || destination.on || destination.relay <= 0) {
        throw new RelayTransferError(
          "The destination table is unavailable.",
          "Meja tujuan tidak tersedia atau sedang digunakan."
        );
      }

      const sourceData: RelaySnapshot = { ...source };
      const now = deps.now();
      const endTime =
        sourceData.endTime == null ? null : getSafeDate(sourceData.endTime);
      if (
        sourceData.endTime != null &&
        (!endTime || !Number.isFinite(endTime.getTime()))
      ) {
        throw new RelayTransferError(
          "The source table has an invalid billing deadline.",
          "Waktu bill meja asal tidak valid. Pindah meja dibatalkan."
        );
      }
      if (endTime && endTime.getTime() <= now.getTime()) {
        throw new RelayTransferError(
          "The source billing session has expired.",
          "Waktu bill sudah habis. Pindah meja dibatalkan agar proses penutupan berjalan normal."
        );
      }

      let destinationTurnOnAttempted = false;
      let sourceTurnOffAttempted = false;
      const destinationRelay = destination.relay;
      const transferredRelay: RelaySnapshot = {
        ...sourceData,
        tableId: toTableId,
        relay: destinationRelay,
        on: true,
        endTime,
      };

      try {
        destinationTurnOnAttempted = true;
        await sendRelayWithRetries(
          destinationRelay,
          true,
          deps.sendRelay,
          deps.delay
        );

        sourceTurnOffAttempted = true;
        await sendRelayWithRetries(
          sourceData.relay,
          false,
          deps.sendRelay,
          deps.delay
        );

        if (endTime && endTime.getTime() <= deps.now().getTime()) {
          throw new RelayTransferError(
            "The source billing session expired during transfer.",
            "Waktu bill habis saat pindah meja. Bill tetap di meja asal dan akan ditutup sesuai waktunya."
          );
        }

        await deps.transferBillingSession(fromTableId, transferredRelay);
      } catch (error) {
        const recoveryErrors: unknown[] = [];
        if (sourceTurnOffAttempted) {
          try {
            await sendRelayWithRetries(
              sourceData.relay,
              true,
              deps.sendRelay,
              deps.delay
            );
          } catch (recoveryError) {
            recoveryErrors.push(recoveryError);
          }
        }
        if (destinationTurnOnAttempted) {
          try {
            await sendRelayWithRetries(
              destinationRelay,
              false,
              deps.sendRelay,
              deps.delay
            );
          } catch (recoveryError) {
            recoveryErrors.push(recoveryError);
          }
        }

        if (recoveryErrors.length > 0) {
          logger.error(
            `[Transfer] Hardware rollback was incomplete for ${fromTableId} -> ${toTableId}:`,
            recoveryErrors
          );
          throw new RelayTransferError(
            "Transfer failed and hardware rollback was incomplete.",
            "Pindah meja gagal. Bill tetap tercatat di meja asal, tetapi relay perlu segera diperiksa."
          );
        }

        if (error instanceof RelayTransferError) throw error;
        throw new RelayTransferError(
          `Transfer failed before the billing session moved: ${
            error instanceof Error ? error.message : String(error)
          }`,
          "Pindah meja gagal. Bill tetap aktif di meja asal; silakan coba lagi."
        );
      }

      deps.updateRelayState(toTableId, transferredRelay);
      deps.clearRelayTimer(fromTableId);
      deps.resetRelay(fromTableId);
      if (endTime) {
        deps.clearRelayTimer(toTableId);
        deps.scheduleRelayTimeout(
          toTableId,
          endTime.getTime(),
          broadcastFn,
          io
        );
      }
      deps.saveStateToFile();
      broadcastFn();
    });
};

export const transferRelaySession = createRelayTransfer();
