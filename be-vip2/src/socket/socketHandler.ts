import { ControlRelay } from "@shared-types/index";
import { getSafeDate } from "../../../shared/utils/getSafeDate";

import { Server, Socket } from "socket.io";
import {
  MIN_BILLABLE_MINUTES,
  MIN_TRANSACTION_AMOUNT
} from "../config/constants";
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
import { saveTransaction, getTableById } from "../services/vip1ApiService";
import { controlVip1Relay } from "../services/vip1RelayApi";
import { controlPsRelay } from "../services/psRelayApi";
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
        clearRelayTimer(tableId);

        // Ensure selectedPromoId and promos are properly stored
        const stateUpdate = {
          ...data,
          tableId: undefined, // avoid circular reference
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
              // On timeout, just reset state (no transaction save for VIP-1, handled by VIP-1 backend)
              resetRelay(tableId);
              saveStateToFile();
              broadcastFn();
            }, delay);

            updateRelayState(tableId, {
              endTime: targetEndTime,
              timer,
            });
          }
        } else {
          // Relay turned off
          resetRelay(tableId);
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
        // Relay dimatikan manual - hitung dan simpan transaction
        const relayData = allRelayState[key];

        if (relayData && relayData.startTime) {
          // Backend membuat endTime saat OFF diterima
          const endTime = new Date();

          // Helper to get timestamp from startTime (handles Date, string, or number)
          let startTimeMs: number;
          if (typeof relayData.startTime === 'number') {
            startTimeMs = relayData.startTime;
          } else if (typeof relayData.startTime === 'string') {
            startTimeMs = Date.parse(relayData.startTime);
          } else if (relayData.startTime instanceof Date) {
            startTimeMs = relayData.startTime.getTime();
          } else {
            logger.warn(`[Warning] Unknown startTime type for relay ${key}, using current time`);
            startTimeMs = Date.now();
          }

          const runningTimeSeconds = Math.round(
            (endTime.getTime() - startTimeMs) / 1000,
          );
          const paymentDetails = calculateFinalPayment(
            relayData,
            runningTimeSeconds,
          );

          // Get promoId from either selectedPromoId (from frontend) or promoId
          const activePromoId = (relayData as any).selectedPromoId || relayData.promoId || null;
          const promos = relayData.promos || [];

          // Find the promo to get its price
          const selectedPromo = activePromoId ? promos.find((p: any) => p.id === activePromoId) : null;
          const promoPrice = selectedPromo ? selectedPromo.price : 0;

          // Ensure computed amount is valid and not zero
          const computedAmount = Number.isFinite(Number(paymentDetails.amount))
            ? Number(paymentDetails.amount)
            : 0;

          // Use promo price if selected, otherwise use calculated price
          const finalAmount = selectedPromo ? promoPrice : (
            runningTimeSeconds >= MIN_BILLABLE_MINUTES * 60
              ? Math.max(computedAmount, MIN_TRANSACTION_AMOUNT)
              : computedAmount
          );

          const dataToSave = {
            cashierName: relayData.cashierName || '',
            customerName: relayData.customerName,
            switch: relayData.relay,
            startTime: relayData.startTime,
            endTime: endTime,
            durationSeconds: runningTimeSeconds,
            paymentType: relayData.paymentType,
            paymentOption: relayData.paymentOption,
            pricingType: activePromoId ? 'promo' : 'hourly',
            location: relayData.location,
            promoId: activePromoId,
            tableId: relayData.tableId,
            totalAmount: finalAmount,
          }

          await saveTransaction(dataToSave);
        } else {
          logger.warn(
            `   [Warning] Relay ${relay} off event but no startTime in state. Skipping transaction.`,
          );
        }
        resetRelay(key);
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

        updateRelayState(key, {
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
      controlRelay(data);
    });

    socket.on(
      "transfer_table",
      (data: { fromTableId: string; toTableId: string }) => {
        const { fromTableId, toTableId } = data;
        const relayState = getRelayState();

        const fromData = relayState[fromTableId];
        let toData = relayState[toTableId];

        if (!toData) {
          getTableById(toTableId).then(table => {
            if (table) {
              // Mapping hasil API ke relayState
              updateRelayState(toTableId, {
                tableId: table.id,
                relay: table.switch,
                location: table.type,
                on: false,
                endTime: null,
                pricingTiers: table.pricingTiers || [],
                customerName: '',
                cashierName: '',
                paymentType: 'bb',
                paymentOption: 'now',
                promoId: undefined,
                previousTransactionId: undefined,
              });
              saveStateToFile();
              broadcastFn();
              // Retry transfer sekali setelah inisialisasi
              socket.emit('transfer_table', { fromTableId, toTableId });
            }
          }).catch(err => {
            logger.error(`Error fetching target table ${toTableId} from VIP-1:`, err);
          });
          return;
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

          // Nyalakan relay tujuan dengan state yang sama
          sendRelay(toRelayNumber, true);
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

          // Matikan relay asal tanpa menyimpan transaksi
          console.log('fromData', fromData)
          clearRelayTimer(fromTableId); // gunakan tableId asal terakhir
          sendRelay(fromData.relay, false);
          resetRelay(fromTableId);

          // Set timer baru untuk relay tujuan
          const endTime = getSafeDate(sourceData.endTime);
          const remainingDuration = endTime
            ? endTime.getTime() - now.getTime()
            : 0;

          if (remainingDuration > 0) {
            const timer = setTimeout(() => {
              handleRelayTimeout(toTableId, broadcastFn, io);
            }, remainingDuration);

            updateRelayState(toTableId, {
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
      const { key } = data; // Expecting key like 'vip2-1'
      const relayState = getRelayState();
      const r = relayState[key];
      if (key && r) {
        saveStateToFile();
        broadcastFn();
      }
    });

    // Interval untuk mengecek reservasi setiap 10 detik - fetch dari backend-vip-1
    // setInterval(async () => {
    //   try {
    //     const reservations = await getActiveReservations();
    //     const relayState = getRelayState();
    //     const currentHour = new Date().getHours();
    //     const currentMinutes = new Date().getMinutes();

    //     for (const res of reservations) {
    //       // Check if auto-on is enabled and current time matches start time
    //       if (
    //         res.autoTurnOn &&
    //         Number(res.startTime) === currentHour &&
    //         currentMinutes < 10
    //       ) {
    //         const tableFromVip1 = await getTableById(res.);
    //         if (!tableFromVip1) continue;

    //         // Cek apakah relay valid dan sedang mati
    //         if (!relayState[tableFromVip1.tableId] || !relayState[tableFromVip1.tableId].on) {
    //           logger.info(
    //             `[Timer] Auto turning on table ${tableFromVip1.tableId} for reservation: ${res.customerName}`,
    //           );

    //           // Mark reservation as active in backend-vip-1
    //           await markReservationAsActive(res.id);

    //           controlRelay({
    //             customerName: res.customerName,
    //             location: res.location as any,
    //             relay: res.tableNumber,
    //             on: true,
    //             duration: res.totalHours * 3600 * 1000,
    //             paymentType: "bb",
    //             createBy: res.createBy,
    //             paymentOption: "later",
    //             pricingTiers: tableFromVip1.pricingTiers,
    //             promos: [],
    //             selectedPromoId: null,
    //             tableId: tableFromVip1.tableId,
    //             isExtension: false,
    //           });
    //         }
    //       }
    //     }
    //   } catch (error) {
    //     logger.error("Error in reservation timer check:", error);
    //   }
    // }, 10000);

    // listen to sync_reservations and save to backend-vip-1 via API
    // socket.on("sync_reservations", async (reservations: Reservation[]) => {
    //   try {
    //     const relayState = getRelayState();
    //     const currentHour = new Date().getHours();
    //     const currentMinutes = new Date().getMinutes();

    //     // For each reservation, create or update in backend-vip-1
    //     for (const res of reservations) {
    //       const tableFromVip1 = await getTableById(res.tableId);

    //       if (!tableFromVip1) continue;

    //       // Prepare data for API call (exclude id untuk create, include untuk update)
    //       const reservationData = {
    //         autoTurnOn: res.autoTurnOn,
    //         createBy: res.createBy,
    //         customerName: res.customerName,
    //         phoneNumber: String(res.phoneNumber),
    //         startTime: Number(res.startTime),
    //         totalHours: res.totalHours,

    //       };

    //       // Create reservation in backend-vip-1
    //       // await createReservation(reservationData);

    //       // Check if should auto-on immediately
    //       if (
    //         res.autoTurnOn &&
    //         Number(res.startTime) === currentHour &&
    //         currentMinutes < 10
    //       ) {
    //         // Cek apakah relay valid dan sedang mati
    //         if (!relayState[tableFromVip1.tableId] || !relayState[tableFromVip1.tableId].on) {
    //           logger.info(
    //             `Auto turning on table ${tableFromVip1.tableId} for reservation: ${res.customerName}`,
    //           );

    //           controlRelay({
    //             customerName: res.customerName,
    //             location: res.location as any,
    //             relay: res.tableNumber,
    //             on: true,
    //             duration: res.totalHours * 3600 * 1000,
    //             paymentType: "bb",
    //             createBy: res.createBy,
    //             paymentOption: "later",
    //             pricingTiers: tableFromVip1.pricingTiers,
    //             promos: [],
    //             selectedPromoId: null,
    //             tableId: tableFromVip1.tableId,
    //             isExtension: false,
    //           });
    //         }
    //       }
    //     }

    //     logger.info(
    //       `Synced ${reservations.length} reservations to backend-vip-1`,
    //     );
    //   } catch (error) {
    //     logger.error("Error handling sync_reservations:", error);
    //   }
    // });
  });
};
