import { Server, Socket } from "socket.io";
import {
  getRelayState,
  updateRelayState,
  clearRelayTimer,
  resetRelay,
} from "../services/relayState";
import {
  sendRelay,
  handleRelayTimeout,
  saveStateToFile,
} from "../services/relayService";
import { calculateFinalPayment } from "../services/priceCalculator";
import { MIN_TRANSACTION_AMOUNT } from "../config/constants";
import { MIN_BILLABLE_MINUTES } from "../config/constants";
import { saveTransaction } from "../services/firebaseService";

export const setupSocketHandlers = (io: Server, broadcastFn: () => void) => {
  io.on("connection", (socket: Socket) => {
    console.log("Client connected:", socket.id);

    // Kirim status saat ini begitu client connect
    const getPublicState = () => {
      const state: Record<number, any> = {};
      const relayState = getRelayState();
      const now = Date.now();

      for (let i = 1; i <= 8; i++) {
        const r = relayState[i];
        if (!r) continue;
        state[i] = {
          on: r.on,
          endTime: r.endTime,
          remaining: r.endTime ? Math.max(0, r.endTime - now) : 0,
          running: r.on && r.startTime ? now - r.startTime : 0,
          metadata: r.metadata,
          pendingPayment: r.pendingPayment || null,
        };
      }
      return state;
    };

    const state = getPublicState();
    for (let i = 1; i <= 8; i++) {
      socket.emit(`relay${i}Update`, state[i]);
    }

    // Listen event kontrol dari client
    socket.on("control_relay", async (data: any) => {
      console.log("=> Received 'control_relay' with data:", data);

      const {
        relay,
        on,
        duration,
        pricingTiers = [],
        promos = [],
        selectedPromoId,
        isExtension,
        previousTransactionId,
        ...clientMetadata
      } = data;

      const relayState = getRelayState();
      if (!relayState[relay]) return;

      try {
        // 1. Bersihkan timer lama jika ada
        clearRelayTimer(relay);

        // 2. Kirim perintah ke hardware
        await sendRelay(relay, on);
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
            pendingPayment: null, // Reset pending payment saat relay dinyalakan
          });
        } else {
          // Relay dimatikan manual - hitung dan simpan transaction
          const relayData = relayState[relay];

          if (relayData && relayData.startTime) {
            // Backend membuat endTime saat OFF diterima
            const endTimeMs = Date.now();
            const runningTimeSeconds = Math.round(
              (endTimeMs - relayData.startTime) / 1000
            );
            const paymentDetails = calculateFinalPayment(
              relayData,
              runningTimeSeconds
            );
            const metadata = relayData.metadata || {};

            // Prevent client-provided metadata dari menyertakan startTime/endTime
            const safeMetadata = { ...metadata };
            delete safeMetadata.startTime;
            delete safeMetadata.endTime;

            // Ensure computed amount is valid and not zero
            const computedAmount = Number.isFinite(
              Number(paymentDetails.amount)
            )
              ? Number(paymentDetails.amount)
              : 0;
            const finalAmount =
              runningTimeSeconds >= MIN_BILLABLE_MINUTES * 60
                ? Math.max(computedAmount, MIN_TRANSACTION_AMOUNT)
                : computedAmount;

            await saveTransaction({
              relay,
              startTime: relayData.startTime,
              endTime: endTimeMs,
              ...safeMetadata,
              totalAmount: finalAmount,
              pricingType: paymentDetails.pricingType,
              promoName: paymentDetails.promoName || undefined,
            });
          } else {
            console.warn(
              `   [Warning] Relay ${relay} off event but no startTime in state. Skipping transaction.`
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
      } catch (err) {
        console.error("!!! Error in 'control_relay' handler:", err);
      }
    });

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
  });
};
