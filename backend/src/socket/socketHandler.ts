import { Server, Socket } from "socket.io";
import {
  MIN_BILLABLE_MINUTES,
  MIN_TRANSACTION_AMOUNT,
  RELAY_COUNT,
} from "../config/constants";
import {
  getTableBySwitchAndType,
  saveTransaction,
} from "../services/vip1ApiService";
import { logger } from "../services/logger";
import { calculateFinalPayment } from "../services/priceCalculator";
import {
  handleRelayTimeout,
  saveStateToFile,
  sendRelay,
} from "../services/relayService";
import {
  clearRelayTimer,
  getRelayState,
  resetRelay,
  updateRelayState,
} from "../services/relayState";
import {
  createReservation,
  getActiveReservations,
  markReservationAsActive,
} from "../services/reservationService";
import { controlVip1Relay } from "../services/vip1RelayApi";
import { ControlRelay, Reservations } from "../utils/interface";
import { getPublicStateWithPayment } from "../utils/stateHelpers";

export const setupSocketHandlers = (io: Server, broadcastFn: () => void) => {
  const controlRelay = async (data: ControlRelay) => {
    const {
      relay,
      on,
      duration,
      location,
      pricingTiers = [],
      promos = [],
      selectedPromoId,
      isExtension,
      previousTransactionId,
      paymentType,
      ...clientMetadata
    } = data;

    // Route to VIP-1 if location is vip1, otherwise handle locally
    if (location === "vip1") {
      logger.info(
        `[ROUTING] Routing control_relay for VIP-1 relay ${relay} to Backend-VIP-1`,
      );
      
      // Update local state tracking for VIP-1 relay
      const relayState = getRelayState();
      if (relayState[relay]) {
        clearRelayTimer(relay);
        
        updateRelayState(relay, { 
          on,
          metadata: {
            ...clientMetadata,
            selectedPromoId,
            previousTransactionId,
          },
          pricingTiers,
          promos,
        });

        // Set start/endTime for state tracking
        if (on) {
          const nowMs = Date.now();
          const currentState = relayState[relay];
          const newStartTime =
            isExtension && currentState?.on && currentState?.startTime
              ? currentState.startTime
              : nowMs;

          updateRelayState(relay, {
            startTime: newStartTime,
          });

          // Set timer if duration is provided
          if (
            typeof duration === "number" &&
            duration > 0 &&
            Number.isFinite(duration)
          ) {
            let targetEndTime = Date.now() + duration;

            if (
              isExtension &&
              currentState &&
              currentState.endTime &&
              currentState.endTime > Date.now()
            ) {
              targetEndTime = currentState.endTime + duration;
            }

            const delay = Math.max(0, targetEndTime - Date.now());
            const timer = setTimeout(() => {
              // On timeout, just reset state (no transaction save for VIP-1, handled by VIP-1 backend)
              resetRelay(relay);
              saveStateToFile();
              broadcastFn();
            }, delay);

            updateRelayState(relay, {
              endTime: targetEndTime,
              timer,
            });
          }
        } else {
          // Relay turned off
          resetRelay(relay);
        }

        saveStateToFile();
        broadcastFn();
      }

      // Forward to VIP-1 API
      const result = await controlVip1Relay({
        relay,
        on,
        duration,
        paymentType,
        ...clientMetadata,
        pricingTiers,
        promos,
        selectedPromoId,
        isExtension,
        previousTransactionId,
      });

      if (!result.success) {
        logger.error(
          `[ROUTING] Failed to control VIP-1 relay: ${result.message}`,
        );
      }
      
      return;
    }

    // Handle local VIP-2 relays
    const relayState = getRelayState();
    if (!relayState[relay]) return;

    try {
      // 1. Bersihkan timer lama jika ada
      clearRelayTimer(relay);

      // 2. Kirim perintah ke hardware dengan retry
      console.log('relay, on', relay, on)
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

      updateRelayState(relay, { on });

      if (on) {
        // Relay dihidupkan - backend mencatat startTime sekarang
        const nowMs = Date.now();
        const currentState = relayState[relay];

        // Jika extend waktu dan relay sedang menyala, pertahankan startTime lama
        const newStartTime =
          isExtension && currentState?.on && currentState?.startTime
            ? currentState.startTime
            : nowMs;

        updateRelayState(relay, {
          startTime: newStartTime,
          metadata: {
            ...clientMetadata,
            selectedPromoId,
            previousTransactionId,
          },
          pricingTiers,
          promos,
          pendingPayment: null,
        });
      } else {
        // Relay dimatikan manual - hitung dan simpan transaction
        const relayData = relayState[relay];

        if (relayData && relayData.startTime) {
          // Backend membuat endTime saat OFF diterima
          const endTimeMs = Date.now();
          const runningTimeSeconds = Math.round(
            (endTimeMs - relayData.startTime) / 1000,
          );
          const paymentDetails = calculateFinalPayment(
            relayData,
            runningTimeSeconds,
          );
          const metadata = relayData.metadata || {};

          // Prevent client-provided metadata dari menyertakan startTime/endTime
          const safeMetadata = { ...metadata };
          delete safeMetadata.startTime;
          delete safeMetadata.endTime;

          // Ensure computed amount is valid and not zero
          const computedAmount = Number.isFinite(Number(paymentDetails.amount))
            ? Number(paymentDetails.amount)
            : 0;
          const finalAmount =
            runningTimeSeconds >= MIN_BILLABLE_MINUTES * 60
              ? Math.max(computedAmount, MIN_TRANSACTION_AMOUNT)
              : computedAmount;

          await saveTransaction({
            ...safeMetadata,
            relay,
            startTime: relayData.startTime,
            endTime: endTimeMs,
            totalAmount: finalAmount,
            pricingType: paymentDetails.pricingType,
            promoName: paymentDetails.promoName || undefined,
            paymentType,
          });
        } else {
          logger.warn(
            `   [Warning] Relay ${relay} off event but no startTime in state. Skipping transaction.`,
          );
        }
        resetRelay(relay);
      }

      // 3. Jika ON dan ada durasi, set timer baru
      if (
        on &&
        typeof duration === "number" &&
        duration > 0 &&
        Number.isFinite(duration)
      ) {
        let targetEndTime = Date.now() + duration;

        // Jika extend, tambahkan durasi ke endTime yang sudah ada (jika masih valid)
        const currentRelay = relayState[relay];
        if (
          isExtension &&
          currentRelay &&
          currentRelay.endTime &&
          currentRelay.endTime > Date.now()
        ) {
          targetEndTime = currentRelay.endTime + duration;
        }

        const delay = Math.max(0, targetEndTime - Date.now());

        const timer = setTimeout(() => {
          handleRelayTimeout(relay, broadcastFn, io);
        }, delay);

        updateRelayState(relay, {
          endTime: targetEndTime,
          timer,
        });
      }

      // 4. Simpan state ke file
      saveStateToFile();

      // 5. Broadcast perubahan status ke semua client
      console.log("   Broadcasting changes now...");
      broadcastFn();
    } catch (err: any) {
      logger.error("!!! Error in 'control_relay' handler:", err.message || err);

      // Cleanup: Clear timer yang mungkin sudah di-set
      clearRelayTimer(relay);

      // Reset state ke kondisi aman jika hardware command gagal
      if (!err.message?.includes('Hardware command failed')) {
        // Jika bukan hardware error, reset state
        resetRelay(relay);
        saveStateToFile();
        broadcastFn();
      } else {
        // Jika hardware error, coba sync state dengan hardware actual
        logger.warn(`[Recovery] Hardware command failed for relay ${relay}, attempting state recovery...`);
        try {
          // Force hardware to safe state (OFF)
          await sendRelay(relay, false).catch(() => { });
          resetRelay(relay);
          saveStateToFile();
          broadcastFn();
        } catch (recoveryErr) {
          logger.error(`[Recovery] Failed to recover relay ${relay}:`, recoveryErr);
        }
      }
    }
  };

  // Interval untuk mengecek reservasi setiap 10 detik - fetch dari backend-vip-1
  setInterval(async () => {
    try {
      const reservations = await getActiveReservations();
      const relayState = getRelayState();
      const currentHour = new Date().getHours();
      const currentMinutes = new Date().getMinutes();

      for (const res of reservations) {
        // Check if auto-on is enabled and current time matches start time
        if (
          res.autoTurnOn &&
          Number(res.startTime) === currentHour &&
          currentMinutes < 10
        ) {
          const relay = Number(res.tableNumber);

          // Cek apakah relay valid dan sedang mati
          if (relayState[relay] && !relayState[relay].on) {
            logger.info(
              `[Timer] Auto turning on Relay ${relay} for reservation: ${res.customerName}`,
            );

            const response = await getTableBySwitchAndType(
              res.tableNumber,
              res.location as any,
            );

            if (!response) {
              continue;
            }

            // Mark reservation as active in backend-vip-1
            await markReservationAsActive(res.id);

            controlRelay({
              customerName: res.customerName,
              relay: res.tableNumber,
              on: true,
              duration: res.totalHours * 3600 * 1000,
              paymentType: "bb",
              transactionType: res.location as any,
              createBy: res.createBy,
              paymentOption: "later",
              pricingTiers: response.pricingTiers,
              promos: [],
              selectedPromoId: null,
              tableId: response.tableId,
              isExtension: false,
            });
          }
        }
      }
    } catch (error) {
      logger.error("Error in reservation timer check:", error);
    }
  }, 10000);

  io.on("connection", (socket: Socket) => {
    // Listen untuk request initial state dari client
    socket.on("request_initial_state", () => {
      const state = getPublicStateWithPayment(RELAY_COUNT);
      for (let i = 1; i <= RELAY_COUNT; i++) {
        const key = `relay${i}Update`;
        socket.emit(key, state[i]);
      }
    });

    // Listen event kontrol dari client
    socket.on("control_relay", async (data: ControlRelay) => {
      console.log("data", data);
      controlRelay(data);
    });

    socket.on(
      "transfer_relay",
      (data: { fromRelay: number; toRelay: number }) => {
        const { fromRelay, toRelay } = data;
        const relayState = getRelayState();

        if (
          relayState[fromRelay] &&
          relayState[fromRelay].on &&
          !relayState[toRelay].on
        ) {
          // Simpan data dari relay asal sebelum di-reset
          const sourceData = { ...relayState[fromRelay] };

          // Nyalakan relay tujuan dengan state yang sama
          const nowMs = Date.now();
          sendRelay(toRelay, true);
          updateRelayState(toRelay, {
            on: true,
            startTime: sourceData.startTime || nowMs,
            endTime: sourceData.endTime,
            metadata: sourceData.metadata || {},
            pricingTiers: sourceData.pricingTiers,
            promos: sourceData.promos,
            pendingPayment: null,
          });

          // Matikan relay asal tanpa menyimpan transaksi
          clearRelayTimer(fromRelay);
          sendRelay(fromRelay, false);
          resetRelay(fromRelay);

          // Set timer baru untuk relay tujuan
          const remainingDuration = sourceData.endTime
            ? sourceData.endTime - nowMs
            : 0;

          if (remainingDuration > 0) {
            const timer = setTimeout(() => {
              handleRelayTimeout(toRelay, broadcastFn, io);
            }, remainingDuration);

            updateRelayState(toRelay, {
              endTime: sourceData.endTime,
              timer,
            });
          }

          // Simpan state dan broadcast perubahan
          saveStateToFile();
          broadcastFn();
        }
      },
    );

    // Listen event penyelesaian pembayaran dari client
    socket.on("resolve_payment", (data: any) => {
      const { relay } = data;
      const relayState = getRelayState();
      const r = relayState[relay];
      if (r && r.pendingPayment) {
        updateRelayState(relay, { pendingPayment: null });
        saveStateToFile();
        broadcastFn();
      }
    });

    // listen to sync_reservations and save to backend-vip-1 via API
    socket.on("sync_reservations", async (reservations: Reservations[]) => {
      try {
        const relayState = getRelayState();
        const currentHour = new Date().getHours();
        const currentMinutes = new Date().getMinutes();

        // For each reservation, create or update in backend-vip-1
        for (const res of reservations) {
          // Calculate endTime from startTime + totalHours
          const endTime = (Number(res.startTime) + res.totalHours) % 24;

          // Prepare data for API call (exclude id untuk create, include untuk update)
          const reservationData = {
            autoTurnOn: res.autoTurnOn,
            createBy: res.createBy,
            customerName: res.customerName,
            location: res.location,
            phoneNumber: String(res.phoneNumber),
            startTime: Number(res.startTime),
            tableNumber: Number(res.tableNumber),
            totalHours: res.totalHours,
            endTime,
          };

          // Create reservation in backend-vip-1
          await createReservation(reservationData);

          // Check if should auto-on immediately
          if (
            res.autoTurnOn &&
            Number(res.startTime) === currentHour &&
            currentMinutes < 10
          ) {
            const relay = Number(res.tableNumber);

            // Cek apakah relay valid dan sedang mati
            if (relayState[relay] && !relayState[relay].on) {
              logger.info(
                `Auto turning on Relay ${relay} for reservation: ${res.customerName}`,
              );

              const response = await getTableBySwitchAndType(
                res.tableNumber,
                res.location as any,
              );

              if (!response) {
                logger.warn(
                  `Table data not found for reservation, skipping auto-on for ${res.customerName} (switch: ${res.tableNumber}, type: ${res.location})`,
                );
                continue;
              }

              controlRelay({
                customerName: res.customerName,
                relay: res.tableNumber,
                on: true,
                duration: res.totalHours * 3600 * 1000,
                paymentType: "bb",
                transactionType: res.location as any,
                createBy: res.createBy,
                paymentOption: "later",
                pricingTiers: response.pricingTiers,
                promos: [],
                selectedPromoId: null,
                tableId: response.tableId,
                isExtension: false,
              });
            }
          }
        }

        logger.info(
          `Synced ${reservations.length} reservations to backend-vip-1`,
        );
      } catch (error) {
        logger.error("Error handling sync_reservations:", error);
      }
    });
  });
};
