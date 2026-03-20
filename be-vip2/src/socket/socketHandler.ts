import { ControlRelay } from "@shared-types/index";
import { getSafeDate } from "../../../shared/utils/getSafeDate";
import { Server, Socket } from "socket.io";
import { logger } from "../services/logger";
import { controlPsRelay } from "../services/psRelayApi";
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
import { getTableById } from "../services/vip1ApiService";
import { controlVip1Relay } from "../services/vip1RelayApi";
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

    // Validate customerName when turning relay ON
    if (on && (!data.customerName || !data.customerName.trim())) {
      logger.error("[Socket] 'control_relay' event missing 'customerName' when turning relay ON. Aborting.");
      // Emit error back to client - use io to emit to the specific table room
      if (io && tableId) {
        io.to(tableId).emit('relay_error', { tableId, error: 'Nama customer tidak boleh kosong' });
      }
      return;
    }

    // Route to VIP-1 if location is vip1, otherwise handle locally
    if (location === "vip1" || location === "ps") {
      const locationName = location === "ps" ? "PS" : "VIP-1";
      logger.info(
        `[ROUTING] Routing control_relay for ${locationName} relay ${relay} to Backend-${locationName}`,
      );

      // Update local state tracking for VIP-1 relay
      const allRelayState = getRelayState();
      // We still want to track VIP1 relays locally for the UI
      if (allRelayState) { // Check if state exists
        // Ensure selectedPromoId and promos are properly stored
        const stateUpdate = {
          ...data,
          tableId, // avoid circular reference
          // Explicitly ensure promo-related fields are stored
          selectedPromoId: data.selectedPromoId || undefined,
          promoId: data.selectedPromoId || undefined, // Also set promoId for easier access
          promos: data.promos || [],
        };

        updateRelayState(tableId, stateUpdate);

        // Set start/endTime for state tracking
        if (on) {
          const now = new Date();
          const currentState = allRelayState[tableId];
          const newStartTime =
            isExtension && currentState?.on && currentState?.startTime
              ? currentState.startTime
              : now;

          updateRelayState(tableId, {
            startTime: newStartTime,
          });

          // Set timer if duration is provided (use promo duration if selected)
          // Note: Infinity duration means no timer should be set (open-ended)
          if (
            typeof finalDuration === "number" &&
            finalDuration > 0 &&
            Number.isFinite(finalDuration)
          ) {
            let targetEndTime = new Date(Date.now() + finalDuration);

            if (
              isExtension &&
              currentState &&
              currentState.endTime &&
              currentState.endTime.getTime() > Date.now()
            ) {
              targetEndTime = new Date(currentState.endTime.getTime() + finalDuration);
            }

            const delay = Math.max(0, targetEndTime.getTime() - Date.now());
            const timer = setTimeout(() => {
              // Use handleRelayTimeout to properly turn off VIP-1/PS relay when timer fires
              handleRelayTimeout(tableId, broadcastFn, io);
            }, delay);

            // Store timer in relayTimers map (not persisted to file)
            setRelayTimer(tableId, timer);

            updateRelayState(tableId, {
              endTime: targetEndTime,
            });
          } else if (finalDuration === Infinity) {
            // Open-ended duration - clear any existing timer and set endTime to null
            clearRelayTimer(tableId);
            updateRelayState(tableId, {
              endTime: null,
            });
          }
        } else {
          // Relay turned off - use helper to calculate and save transaction
          await handleRelayOff(tableId, relay, location || 'vip1');
        }

        saveStateToFile();
        broadcastFn();
      }

      // Forward to VIP-1 or PS API (simplified - only relay number and on/off)
      const result = location === "ps"
        ? await controlPsRelay(relay, on)
        : await controlVip1Relay(relay, on);

      if (!result.success) {
        logger.error(
          `[ROUTING] Failed to control VIP-1 relay: ${result.message}`,
        );
      }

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
        let toData = relayState[toTableId];

        if (!toData) {
          // Check if we're in a retry scenario to prevent infinite loops
          // Use a custom header or check if this is a recursive call
          const isRetry = (socket as any)._transferRetry;

          if (isRetry) {
            logger.warn(`[Transfer] Skipping recursive retry for table ${toTableId} to prevent infinite loop`);
            return;
          }

          // Fetch table info from API and retry transfer after state is updated
          try {
            const table = await getTableById(toTableId);
            if (table) {
              // Mapping hasil API ke relayState
              updateRelayState(toTableId, {
                tableId: table.id,
                relay: table.switch,
                location: table.type,
                on: false,
                endTime: null,
                pricingTiers: table.pricingTiers || [],
                customerName: null,
                cashierName: '',
                paymentType: 'bb',
                paymentOption: 'now',
                promoId: undefined,
                previousTransactionId: undefined,
              });
              saveStateToFile();
              broadcastFn();

              // Mark as retry and emit transfer again
              (socket as any)._transferRetry = true;
              socket.emit('transfer_table', { fromTableId, toTableId });
              // Reset the flag after a delay to allow future transfers
              setTimeout(() => {
                (socket as any)._transferRetry = false;
              }, 5000);
              return;
            }
          } catch (err) {
            logger.error(`Error fetching target table ${toTableId} from VIP-1:`, err);
          }
          return; // Failed to get table data
        }
        const toRelayNumber = toData?.relay;

        if (
          fromData &&
          fromData.on &&
          (!toData || !toData.on) &&
          toRelayNumber
        ) {
          // Simpan data dari meja asal sebelum di-reset
          const sourceData = { ...fromData };
          const now = new Date();
          const fromLocation = fromData.location || 'vip1';
          const toLocation = toData.location || 'vip1';

          // Helper function untuk controlling relay berdasarkan location
          const controlRelayByLocation = async (relayNum: number, turnOn: boolean, location: string) => {
            if (location === 'ps') {
              return await controlPsRelay(relayNum, turnOn);
            } else if (location === 'vip1') {
              return await controlVip1Relay(relayNum, turnOn);
            } else {
              // vip2 - use local hardware
              await sendRelay(relayNum, turnOn);
              return { success: true };
            }
          };

          try {
            // Nyalakan relay tujuan dengan state yang sama (wait for hardware)
            await controlRelayByLocation(toRelayNumber, true, toLocation);
            logger.info(`[Transfer] Turned on relay ${toRelayNumber} for table ${toTableId} (location: ${toLocation})`);

            updateRelayState(toTableId, {
              ...sourceData,
              tableId: toTableId, // pastikan tableId tujuan
              relay: toRelayNumber,
              location: toLocation, // update location to destination's location
              on: true,
              startTime: sourceData.startTime || now,
              endTime: sourceData.endTime,
              pricingTiers: sourceData.pricingTiers,
              promos: sourceData.promos,
            });

            // Matikan relay asal (wait for hardware) - don't create transaction
            await controlRelayByLocation(fromData.relay, false, fromLocation);
            logger.info(`[Transfer] Turned off relay ${fromData.relay} for table ${fromTableId} (location: ${fromLocation})`);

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

              await controlRelayByLocation(toRelayNumber, false, toLocation).catch(() => { });
              await controlRelayByLocation(fromData.relay, false, fromLocation).catch(() => { });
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
