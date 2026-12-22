import { ControlRelay, RelayData } from "@shared-types/index";
import { getSafeDate } from "../../../shared/utils/getSafeDate";
import { randomUUID } from "crypto";
import { Server, Socket } from "socket.io";
import { BUSINESS_TIMEZONE } from "../config/constants";
import { logger } from "../services/logger";
import {
  saveStateToFile,
  sendRelay,
} from "../services/relayService";
import { scheduleRelayTimeout } from "../services/relayTimeout";
import {
  clearRelayTimer,
  getRelayState,
  getRelayStartRejection,
  resetRelay,
  updateRelayState,
  withRelayLocks,
} from "../services/relayState";
import { handleRelayOff } from "../services/transactionHelper";
import { getPublicStateWithPayment } from "../utils/stateHelpers";
import { printBillingReceipt } from "../services/billingReceipt";
import {
  activateBillingSession,
  cancelBillingSession,
  markBillingSessionStopping,
  prepareBillingSession,
  transferBillingSession,
} from "../services/billingPersistence";
import {
  AuthError,
  authorizeLocalAction,
  isLocalPrincipalBoundToInstallation,
  LocalPrincipal,
  verifyLocalSession,
} from "../services/authService";

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const getSocketPrincipal = async (socket: Socket): Promise<LocalPrincipal> => {
  const cookieHeader = socket.handshake.headers.cookie || "";
  const tokenCookie = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("local_session="));
  if (!tokenCookie) throw new Error("Authentication required.");
  const token = decodeURIComponent(tokenCookie.slice("local_session=".length));
  const principal = verifyLocalSession(token);
  if (!(await isLocalPrincipalBoundToInstallation(principal))) {
    throw new Error("Branch authorization failed.");
  }
  return principal;
};

export const isAllowedSocketOrigin = (
  origin: string | undefined,
  allowedOrigin: string | string[],
  isSameOriginRequest = false
): boolean =>
  isSameOriginRequest ||
  (origin !== undefined &&
    (Array.isArray(allowedOrigin)
      ? allowedOrigin.includes(origin)
      : origin === allowedOrigin));

export const setupSocketHandlers = (io: Server, broadcastFn: () => void) => {
  io.use((socket, next) => {
    void getSocketPrincipal(socket)
      .then((principal) => {
        socket.data.principal = principal;
        next();
      })
      .catch(() => next(new Error("unauthorized")));
  });

  const retryCancelledRelayShutdown = (
    tableId: string,
    relayNumber: number,
    sessionId: string
  ): void => {
    setTimeout(() => {
      void withRelayLocks([tableId], async () => {
        const current = getRelayState()[tableId];
        if (current?.billingSessionId !== sessionId) return;
        try {
          await sendRelay(relayNumber, false);
          resetRelay(tableId);
          saveStateToFile();
          broadcastFn();
        } catch (error) {
          logger.error(
            `[Recovery] Retrying shutdown for cancelled relay ${relayNumber} failed:`,
            error
          );
          retryCancelledRelayShutdown(tableId, relayNumber, sessionId);
        }
      }).catch((error) => {
        logger.error(
          `[Recovery] Cancelled relay shutdown retry failed for ${tableId}:`,
          error
        );
        retryCancelledRelayShutdown(tableId, relayNumber, sessionId);
      });
    }, 5000);
  };

  const controlRelay = async (data: ControlRelay, requestingSocket?: Socket) => {
    const {
      tableId,
      relay,
      on,
      duration,
      isExtension,
      selectedPromoId,
      promos
    } = data;
    // If promo is selected, use promo's totalHour as duration
    let finalDuration = duration;
    if (selectedPromoId && promos && promos.length > 0) {
      const selectedPromo = promos.find(p => p.id === selectedPromoId);
      if (selectedPromo && selectedPromo.totalHour) {
        finalDuration = selectedPromo.totalHour * 3600 * 1000; // Convert hours to ms
        logger.info('[Promo] Using promo duration:', selectedPromo.totalHour, 'hours');
      }
    }

    if (!tableId) {
      logger.error("[Socket] 'control_relay' event missing 'tableId'. Aborting.");
      return;
    }

    if (
      on &&
      data.paymentOption === "now" &&
      (!Number.isFinite(finalDuration) || finalDuration <= 0)
    ) {
      requestingSocket?.emit("relay_error", {
        tableId,
        error: "Pembayaran sekarang memerlukan durasi tetap. Untuk Open, pilih Bayar Nanti.",
      });
      return;
    }

    if (
      on &&
      data.paymentOption === "now" &&
      data.paymentType !== "tunai" &&
      data.paymentType !== "transfer"
    ) {
      requestingSocket?.emit("relay_error", {
        tableId,
        error: "Metode pembayaran harus dipilih untuk Bayar Sekarang.",
      });
      return;
    }

    // Use 'org' as default if customerName is not provided
    if (on && (!data.customerName || !data.customerName.trim())) {
      logger.info("[Socket] 'control_relay' event missing 'customerName', using 'org' as default.");
      data.customerName = 'org';
    }

    const allRelayState = getRelayState();
    const currentSessionState = allRelayState[tableId];
    if (on) {
      const rejection = getRelayStartRejection(
        currentSessionState,
        Boolean(isExtension)
      );
      if (rejection) {
        logger.warn(`[Relay] Refusing to start ${tableId}: ${rejection}`);
        requestingSocket?.emit("relay_error", { tableId, error: rejection });
        return;
      }
    }
    // The updateRelayState will create if not exists, so no need for a guard here.
    let hardwareSuccess = false;
    let preparedSession:
      | (Omit<RelayData, "timer"> & { billingSessionId: string })
      | null = null;
    let sessionPrepared = false;
    let isNewSession = false;

    try {
      // 1. Bersihkan timer lama jika ada
      clearRelayTimer(tableId);
      const key = tableId;
      const currentState = currentSessionState;
      const now = new Date();
      const isExistingSession =
        on && isExtension && Boolean(currentState?.on);
      const billingSessionId = on
        ? isExistingSession
          ? currentState!.billingSessionId!
          : randomUUID()
        : currentState?.billingSessionId;
      let newStartTime =
        isExistingSession && currentState?.startTime
          ? currentState.startTime
          : now;
      let targetEndTime: Date | null = currentState?.endTime ?? null;

      if (
        on &&
        typeof finalDuration === "number" &&
        finalDuration > 0 &&
        Number.isFinite(finalDuration)
      ) {
        targetEndTime = new Date(
          isExtension &&
            currentState?.endTime &&
            currentState.endTime.getTime() > Date.now()
            ? currentState.endTime.getTime() + finalDuration
            : Date.now() + finalDuration
        );
      } else if (on && finalDuration === Infinity) {
        targetEndTime = null;
      }

      if (on) {
        preparedSession = {
          billingSessionId: billingSessionId!,
          on: true,
          endTime: targetEndTime,
          startTime: newStartTime,
          pricingTiers: data.pricingTiers,
          promos: data.promos,
          customerName: data.customerName || "org",
          tableId,
          relay,
          promoId: selectedPromoId ?? undefined,
          selectedPromoId,
          paymentType: data.paymentType,
          paymentOption: data.paymentOption,
          cashierName: data.cashierName,
          billingTimezone: isExistingSession
            ? currentState?.billingTimezone ?? BUSINESS_TIMEZONE
            : BUSINESS_TIMEZONE,
        };
        isNewSession = !isExistingSession;
        if (isNewSession) {
          const principal = requestingSocket?.data.principal as
            | LocalPrincipal
            | undefined;
          await prepareBillingSession(
            preparedSession,
            principal?.globalUserId
          );
          sessionPrepared = true;
        }
      }

      // 2. Kirim perintah ke hardware dengan retry
      if (!on) {
        try {
          await markBillingSessionStopping(tableId);
        } catch (error) {
          logger.error(
            `[Database] Could not mark billing session for ${tableId} as stopping:`,
            error
          );
        }
      }

      let retryCount = 0;

      while (retryCount < 3 && !hardwareSuccess) {
        try {
          await sendRelay(relay, on);
          hardwareSuccess = true;
          logger.info(`[Hardware] Relay ${relay} berhasil diubah ke ${on ? 'ON' : 'OFF'}`);
        } catch (hwError: any) {
          retryCount++;
          logger.error(`[Hardware] Retry ${retryCount}/3 - Gagal mengubah relay ${relay}: ${hwError.message || hwError}`);
          if (retryCount >= 3) {
            throw new Error(`Hardware command failed after 3 retries: ${hwError.message}`);
          }
          // Wait 500ms before retry
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }

      if (on) {
        const activatedAt = new Date();
        if (!isExistingSession) {
          newStartTime = activatedAt;
        }
        if (
          typeof finalDuration === "number" &&
          finalDuration > 0 &&
          Number.isFinite(finalDuration)
        ) {
          targetEndTime = new Date(
            isExtension &&
              currentState?.endTime &&
              currentState.endTime.getTime() > activatedAt.getTime()
              ? currentState.endTime.getTime() + finalDuration
              : activatedAt.getTime() + finalDuration
          );
        }
      }

      updateRelayState(key, { on });

      if (on) {
        const sessionToActivate = preparedSession;
        if (!sessionToActivate) {
          throw new Error("Billing session was not prepared before relay activation.");
        }
        updateRelayState(key, {
          ...data,
          startTime: newStartTime,
          endTime: targetEndTime,
          billingSessionId: billingSessionId!,
          selectedPromoId,
          billingTimezone: sessionToActivate.billingTimezone,
        });
        await activateBillingSession({
          ...sessionToActivate,
          ...getRelayState()[key],
          billingSessionId: billingSessionId!,
          on: true,
          endTime: targetEndTime,
          startTime: newStartTime,
          tableId,
          relay,
        }, isExistingSession);
        if (!isExistingSession && sessionToActivate.paymentOption === "now") {
          const durationSeconds = Math.floor(finalDuration / 1000);
          printBillingReceipt({
            cashierName: sessionToActivate.cashierName || "Kasir",
            paymentType: sessionToActivate.paymentType,
            customerName: sessionToActivate.customerName || "org",
            relayNumber: sessionToActivate.relay,
            startTime: newStartTime,
            durationSeconds,
            pricingTiers: sessionToActivate.pricingTiers,
            promos: sessionToActivate.promos,
            selectedPromoId: sessionToActivate.selectedPromoId ?? null,
            billingTimezone:
              sessionToActivate.billingTimezone ?? BUSINESS_TIMEZONE,
          });
        }
      } else {
        // Relay dimatikan manual - use helper to calculate and save transaction
        await handleRelayOff(key, relay, () => {
          saveStateToFile();
          broadcastFn();
        });
      }

      // 3. Jika ON dan ada durasi, set timer baru
      if (on && targetEndTime) {
        scheduleRelayTimeout(
          key,
          targetEndTime.getTime(),
          broadcastFn,
          io
        );

      } else if (on && finalDuration === Infinity) {
        // Open-ended billiard sessions have no end time.
        clearRelayTimer(key);
        updateRelayState(key, {
          endTime: null,
        });
      }

      // 4. Simpan state ke file
      saveStateToFile();

      // 5. Broadcast perubahan status ke semua client
      broadcastFn();
    } catch (err: unknown) {
      const detail = getErrorMessage(err);
      logger.error(
        `[Relay] control_relay failed: relay=${relay}, table=${tableId}, action=${on ? "ON" : "OFF"}, error=${detail}`
      );

      // Cleanup: Clear timer yang mungkin sudah di-set
      clearRelayTimer(tableId);

      if (sessionPrepared && isNewSession && preparedSession) {
        try {
          await cancelBillingSession(
            preparedSession,
            detail || "Relay failed to start."
          );
        } catch (cancelError) {
          logger.error("[Database] Failed to cancel pending billing session:", cancelError);
        }
      }

      if (on && hardwareSuccess && !isNewSession) {
        try {
          await sendRelay(relay, false);
          updateRelayState(tableId, { on: false });
          await handleRelayOff(tableId, relay, () => {
            saveStateToFile();
            broadcastFn();
          });
        } catch (recoveryError) {
          logger.error(
            `[Recovery] Failed to stop existing billing session on relay ${relay}:`,
            recoveryError
          );
          if (getRelayState()[tableId]?.on) {
            const retryAt = new Date(Date.now() + 5000);
            updateRelayState(tableId, { endTime: retryAt });
            scheduleRelayTimeout(
              tableId,
              retryAt.getTime(),
              broadcastFn,
              io
            );
          }
        }
        saveStateToFile();
        broadcastFn();
      } else if (on && hardwareSuccess) {
        try {
          await sendRelay(relay, false);
          resetRelay(tableId);
        } catch (recoveryError) {
          logger.error(
            `[Recovery] Failed to stop cancelled relay ${relay}:`,
            recoveryError
          );
          const sessionId = getRelayState()[tableId]?.billingSessionId;
          if (sessionId) {
            retryCancelledRelayShutdown(tableId, relay, sessionId);
          }
        }
        saveStateToFile();
        broadcastFn();
      } else if (!on && hardwareSuccess) {
        saveStateToFile();
        broadcastFn();
      } else if (!on && detail.includes("Hardware command failed")) {
        logger.warn(
          `[Recovery] Retrying shutdown for relay ${tableId} after command failure.`
        );
        try {
          await sendRelay(relay, false);
          updateRelayState(tableId, { on: false });
          await handleRelayOff(tableId, relay, () => {
            saveStateToFile();
            broadcastFn();
          });
        } catch (recoveryError) {
          logger.error(
            `[Recovery] Could not safely finalize relay ${relay}:`,
            recoveryError
          );
          if (getRelayState()[tableId]?.on) {
            const retryAt = new Date(Date.now() + 5000);
            updateRelayState(tableId, { endTime: retryAt });
            scheduleRelayTimeout(
              tableId,
              retryAt.getTime(),
              broadcastFn,
              io
            );
          }
        }
        saveStateToFile();
        broadcastFn();
      } else if (detail.includes("Hardware command failed")) {
        // Jika hardware error, coba sync state dengan hardware actual
        logger.warn(`[Recovery] Hardware command failed for relay ${tableId}, attempting state recovery...`);
        try {
          // Force hardware to safe state (OFF)
          await sendRelay(relay, false);
          resetRelay(tableId);
          saveStateToFile();
          broadcastFn();
        } catch (recoveryErr) {
          logger.error(`[Recovery] Failed to recover relay ${relay}:`, recoveryErr);
        }
      } else {
        resetRelay(tableId);
        saveStateToFile();
        broadcastFn();
      }

      requestingSocket?.emit("relay_error", {
        tableId,
        relay,
        error: `Relay ${relay} gagal ${on ? "ON" : "OFF"}: ${detail}`,
      });
    }
  };



  io.on("connection", (socket: Socket) => {
    const principal = socket.data.principal as LocalPrincipal;

    // Listen untuk request initial state dari client
    socket.on("request_initial_state", async () => {
      try {
        let canViewAllState = false;
        try {
          canViewAllState = await authorizeLocalAction(
            principal,
            "relay:control"
          );
        } catch (error) {
          if (
            !(error instanceof AuthError) ||
            error.code !== "DEVICE_NOT_ENROLLED"
          ) {
            throw error;
          }
        }
        if (canViewAllState) {
          socket.emit("initial_state", getPublicStateWithPayment());
          return;
        }
        if (await authorizeLocalAction(principal, "relay:control", true)) {
          const ownActiveSessions = Object.fromEntries(
            Object.entries(getPublicStateWithPayment()).filter(([tableId]) => {
              const session = getRelayState()[tableId];
              return session?.on && session.cashierName === principal.name;
            })
          );
          socket.emit("initial_state", ownActiveSessions);
          return;
        }
        socket.emit("relay_error", {
          error: "Not authorized to view relay state.",
        });
      } catch (error) {
        logger.error("[Socket] Initial state authorization failed:", error);
        socket.emit("relay_error", {
          error: "Relay state is unavailable.",
        });
      }
    });

    // Listen event kontrol dari client
    socket.on("control_relay", async (data: ControlRelay) => {
      if (!data?.tableId || typeof data.on !== "boolean") {
        return;
      }
      await withRelayLocks([data.tableId], async () => {
        const current = getRelayState()[data.tableId];
        const isSafeStop =
          data.on === false &&
          Boolean(current?.on) &&
          current?.cashierName === principal.name;
        const authorized = await authorizeLocalAction(
          principal,
          "relay:control",
          isSafeStop
        );
        if (!authorized || (data.on === false && !isSafeStop)) {
          socket.emit("relay_error", {
            tableId: data.tableId,
            error: "Not authorized to control this relay.",
          });
          return;
        }
        await controlRelay({ ...data, cashierName: principal.name }, socket);
      }).catch((error) => {
        const detail = getErrorMessage(error);
        logger.error(
          `[Relay] control_relay authorization/control failed: relay=${data.relay}, table=${data.tableId}, action=${data.on ? "ON" : "OFF"}, error=${detail}`
        );
        socket.emit("relay_error", {
          tableId: data.tableId,
          relay: data.relay,
          error: `Relay ${data.relay} gagal ${data.on ? "ON" : "OFF"}: ${detail}`,
        });
      });
    });

    socket.on(
      "transfer_table",
      async (data: { fromTableId: string; toTableId: string }) => {
        const { fromTableId, toTableId } = data;
        if (typeof fromTableId !== "string" || typeof toTableId !== "string") {
          return;
        }
        await withRelayLocks([fromTableId, toTableId], async () => {
        if (!(await authorizeLocalAction(principal, "table:transfer"))) {
          socket.emit("relay_error", {
            tableId: fromTableId,
            error: "Not authorized to transfer this table.",
          });
          return;
        }
        const relayState = getRelayState();

        const fromData = relayState[fromTableId];
        const toData = relayState[toTableId];

        if (!toData) {
          logger.warn(`[Transfer] Refusing transfer to unknown local table ${toTableId}`);
          return;
        }
        if (!fromData) {
          logger.warn(`[Transfer] Refusing transfer from inactive table ${fromTableId}`);
          return;
        }
        const toRelayNumber = toData.relay;

        if (
          fromData &&
          fromData.on &&
          (!toData || !toData.on) &&
          toRelayNumber
        ) {
          // Simpan data dari meja asal sebelum di-reset
          const sourceData = { ...fromData };
          const now = new Date();
          try {
            // Nyalakan relay tujuan dengan state yang sama (wait for hardware)
            await sendRelay(toRelayNumber, true);
            logger.info(`[Transfer] Turned on relay ${toRelayNumber} for table ${toTableId}`);

            updateRelayState(toTableId, {
              ...sourceData,
              tableId: toTableId, // pastikan tableId tujuan
              relay: toRelayNumber,
              on: true,
              startTime: sourceData.startTime || now,
              endTime: sourceData.endTime,
              pricingTiers: sourceData.pricingTiers,
              promos: sourceData.promos,
            });

            // Matikan relay asal (wait for hardware) - don't create transaction
            await sendRelay(fromData.relay, false);
            logger.info(`[Transfer] Turned off relay ${fromData.relay} for table ${fromTableId}`);

            // Clear timer untuk meja asal
            clearRelayTimer(fromTableId);

            // Reset state meja asal (tanpa memicu transaksi baru)
            resetRelay(fromTableId);

            await transferBillingSession(fromTableId, {
              ...sourceData,
              tableId: toTableId,
              relay: toRelayNumber,
              on: true,
              endTime: sourceData.endTime,
              startTime: sourceData.startTime || now,
            });

            // Set timer baru untuk relay tujuan
            const endTime = getSafeDate(sourceData.endTime);
            const remainingDuration = endTime
              ? endTime.getTime() - now.getTime()
              : 0;

            if (remainingDuration > 0) {
              // Clear existing timer for destination if any
              clearRelayTimer(toTableId);

              scheduleRelayTimeout(
                toTableId,
                endTime.getTime(),
                broadcastFn,
                io
              );

              updateRelayState(toTableId, {
                endTime: sourceData.endTime,
              });
            }

            // Simpan state dan broadcast perubahan
            saveStateToFile();
            broadcastFn();

            logger.info(`[Transfer] Successfully transferred table ${fromTableId} to ${toTableId}`);
          } catch (err: any) {
            logger.error(`[Transfer] Error during table transfer:`, err.message || err);

            // Attempt to recover - reset both tables to safe state
            try {
              // Clear timers to prevent orphaned timers from running
              clearRelayTimer(fromTableId);
              clearRelayTimer(toTableId);

              await sendRelay(toRelayNumber, false).catch(() => { });
              await sendRelay(fromData.relay, false).catch(() => { });
              resetRelay(fromTableId);
              if (toData) {
                resetRelay(toTableId);
              }
              saveStateToFile();
              broadcastFn();
            } catch (recoveryErr) {
              logger.error(`[Transfer] Failed to recover from transfer error:`, recoveryErr);
            }
          }
        }
        });
      },
    );

    // Listen event penyelesaian pembayaran dari client
    socket.on("resolve_payment", async (data: { key?: string }) => {
      const key = typeof data?.key === "string" ? data.key : "";
      const relayState = getRelayState();
      const current = relayState[key];
      if (
        key &&
        current &&
        current.cashierName === principal.name &&
        (await authorizeLocalAction(
          principal,
          "transaction:resolve",
          Boolean(current.on)
        ))
      ) {
        saveStateToFile();
        broadcastFn();
      } else if (key) {
        socket.emit("relay_error", {
          tableId: key,
          error: "Not authorized to resolve this payment.",
        });
      }
    });


  });
};
