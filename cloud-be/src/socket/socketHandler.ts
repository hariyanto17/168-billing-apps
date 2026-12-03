import { ControlRelay } from "@shared-types/index";
import { getSafeDate } from "../../../shared/utils/getSafeDate";
import { Server, Socket } from "socket.io";
import { logger } from "../services/logger";
import {
  handleRelayTimeout,
  saveStateToFile,
  sendRelay,
} from "../services/relayService";
import {
  clearRelayTimer,
  getRelayState,
  resetRelay,
  setRelayTimer,
  updateRelayState,
} from "../services/relayState";
import { handleRelayOff } from "../services/transactionHelper";
import { getPublicStateWithPayment } from "../utils/stateHelpers";

export const setupSocketHandlers = (io: Server, broadcastFn: () => void) => {
  const controlRelay = async (data: ControlRelay) => {
    const {
      // `relay` is the number, `location` is the type (ps, vip1, vip2)
      tableId,
      relay,
      on,
      duration,
      location,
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

    // Use 'org' as default if customerName is not provided
    if (on && (!data.customerName || !data.customerName.trim())) {
      logger.info("[Socket] 'control_relay' event missing 'customerName', using 'org' as default.");
      data.customerName = 'org';
    }

    if (location !== "vip2") {
      logger.error(`[Socket] Refusing relay control for unsupported location: ${location}`);
      return;
    }

    // Handle local VIP-2 relays
    const allRelayState = getRelayState();
    // The updateRelayState will create if not exists, so no need for a guard here.

    try {
      // 1. Bersihkan timer lama jika ada
      clearRelayTimer(tableId);
      const key = tableId;
      // 2. Kirim perintah ke hardware dengan retry
      let retryCount = 0;
      let hardwareSuccess = false;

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

      updateRelayState(key, { on });

      if (on) {
        // Relay dihidupkan - backend mencatat startTime sekarang
        const now = new Date();
        const currentState = allRelayState[key];

        // Jika extend waktu dan relay sedang menyala, pertahankan startTime lama
        const newStartTime =
          isExtension && currentState?.on && currentState?.startTime
            ? currentState.startTime
            : now;

        updateRelayState(key, {
          ...data,
          startTime: newStartTime,
        });
      } else {
        // Relay dimatikan manual - use helper to calculate and save transaction
        await handleRelayOff(key, relay, location || 'vip2');
      }

      // 3. Jika ON dan ada durasi, set timer baru
      if (
        on &&
        typeof finalDuration === "number" &&
        finalDuration > 0 &&
        Number.isFinite(finalDuration)
      ) {
        let targetEndTime = new Date(Date.now() + finalDuration);

        // Jika extend, tambahkan durasi ke endTime yang sudah ada (jika masih valid)
        const currentRelay = allRelayState[key];
        if (
          isExtension &&
          currentRelay &&
          currentRelay.endTime &&
          currentRelay.endTime.getTime() > Date.now()
        ) {
          targetEndTime = new Date(currentRelay.endTime.getTime() + finalDuration);
        }

        const delay = Math.max(0, targetEndTime.getTime() - Date.now());

        const timer = setTimeout(() => {
          handleRelayTimeout(key, broadcastFn, io);
        }, delay);

        // Store timer in relayTimers map (not persisted to file)
        setRelayTimer(key, timer);

        updateRelayState(key, {
          endTime: targetEndTime,
        });
      } else if (on && finalDuration === Infinity) {
        // Open-ended duration for local VIP-2 relays - clear any existing timer and set endTime to null
        clearRelayTimer(key);
        updateRelayState(key, {
          endTime: null,
        });
      }

      // 4. Simpan state ke file
      saveStateToFile();

      // 5. Broadcast perubahan status ke semua client
      broadcastFn();
    } catch (err: any) {
      logger.error("!!! Error in 'control_relay' handler:", err.message || err);

      // Cleanup: Clear timer yang mungkin sudah di-set
      clearRelayTimer(tableId);

      // Reset state ke kondisi aman jika hardware command gagal
      if (!err.message?.includes('Hardware command failed')) {
        // Jika bukan hardware error, reset state
        resetRelay(tableId);
        saveStateToFile();
        broadcastFn();
      } else {
        // Jika hardware error, coba sync state dengan hardware actual
        logger.warn(`[Recovery] Hardware command failed for relay ${tableId}, attempting state recovery...`);
        try {
          // Force hardware to safe state (OFF)
          await sendRelay(relay, false).catch(() => { });
          resetRelay(tableId);
          saveStateToFile();
          broadcastFn();
        } catch (recoveryErr) {
          logger.error(`[Recovery] Failed to recover relay ${relay}:`, recoveryErr);
        }
      }
    }
  };



  io.on("connection", (socket: Socket) => {
    // Listen untuk request initial state dari client
    socket.on("request_initial_state", () => {
      const state = getPublicStateWithPayment();
      socket.emit('initial_state', state);
    });

    // Listen event kontrol dari client
    socket.on("control_relay", async (data: ControlRelay) => {
      await controlRelay(data);
    });

    socket.on(
      "transfer_table",
      async (data: { fromTableId: string; toTableId: string }) => {
        const { fromTableId, toTableId } = data;
        const relayState = getRelayState();

        const fromData = relayState[fromTableId];
        const toData = relayState[toTableId];

        if (!toData) {
          logger.warn(`[Transfer] Refusing transfer to unknown local table ${toTableId}`);
          return;
        }
        if (
          !fromData ||
          fromData.location !== "vip2" ||
          toData.location !== "vip2"
        ) {
          logger.warn("[Transfer] Refusing transfer for non-VIP-2 table state");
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
            logger.info(`[Transfer] Turned on relay ${toRelayNumber} for table ${toTableId} (location: vip2)`);

            updateRelayState(toTableId, {
              ...sourceData,
              tableId: toTableId, // pastikan tableId tujuan
              relay: toRelayNumber,
              location: "vip2",
              on: true,
              startTime: sourceData.startTime || now,
              endTime: sourceData.endTime,
              pricingTiers: sourceData.pricingTiers,
              promos: sourceData.promos,
            });

            // Matikan relay asal (wait for hardware) - don't create transaction
            await sendRelay(fromData.relay, false);
            logger.info(`[Transfer] Turned off relay ${fromData.relay} for table ${fromTableId} (location: vip2)`);

            // Clear timer untuk meja asal
            clearRelayTimer(fromTableId);

            // Reset state meja asal (tanpa memicu transaksi baru)
            resetRelay(fromTableId);

            // Set timer baru untuk relay tujuan
            const endTime = getSafeDate(sourceData.endTime);
            const remainingDuration = endTime
              ? endTime.getTime() - now.getTime()
              : 0;

            if (remainingDuration > 0) {
              // Clear existing timer for destination if any
              clearRelayTimer(toTableId);

              const timer = setTimeout(() => {
                handleRelayTimeout(toTableId, broadcastFn, io);
              }, remainingDuration);

              // Use setRelayTimer for proper timer storage (not persisted to file)
              setRelayTimer(toTableId, timer);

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
      },
    );

    // Listen event penyelesaian pembayaran dari client
    socket.on("resolve_payment", (data: any) => {
      const { key } = data; // Expecting key like 'vip2-1'
      const relayState = getRelayState();
      const r = relayState[key];
      if (key && r) {
        saveStateToFile();
        broadcastFn();
      }
    });


  });
};
