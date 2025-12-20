import {
  getRelayState,
  updateRelayState,
  clearRelayTimer,
  resetRelay,
} from "../services/relayState.js";
import {
  sendRelay,
  handleRelayTimeout,
  saveStateToFile,
} from "../services/relayService.js";
import { saveTransaction } from "../services/firebaseService.js";
import { calculateFinalPayment } from "../priceCalculator.js";

export const setupSocketHandlers = (io, broadcastFn) => {
  io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);

    // Kirim status saat ini begitu client connect
    const getPublicState = () => {
      const state = {};
      const relayState = getRelayState();
      const now = Date.now();

      for (let i = 1; i <= 8; i++) {
        const r = relayState[i];
        state[i] = {
          on: r.on,
          endTime: r.endTime,
          remaining: r.endTime ? Math.max(0, r.endTime - now) : 0,
          running: r.on && r.startTime ? now - r.startTime : 0,
          metadata: r.metadata,
        };
      }
      return state;
    };

    const state = getPublicState();
    for (let i = 1; i <= 8; i++) {
      socket.emit(`relay${i}Update`, state[i]);
    }

    // Listen event kontrol dari client
    socket.on("control_relay", async (data) => {
      console.log("=> Received 'control_relay' with data:", data);

      const {
        relay,
        on,
        duration,
        pricingTiers = [],
        promos = [],
        selectedPromoId,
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
          // Relay dihidupkan
          const startTime = Date.now();
          updateRelayState(relay, {
            startTime,
            metadata: {
              ...clientMetadata,
              selectedPromoId,
            },
            pricingTiers,
            promos,
          });
        } else {
          // Relay dimatikan manual - hitung dan simpan transaction
          const relayData = relayState[relay];
          if (relayData.startTime) {
            const runningTimeSeconds = Math.round(
              (Date.now() - relayData.startTime) / 1000
            );
            const paymentDetails = calculateFinalPayment(
              relayData,
              runningTimeSeconds
            );
            const metadata = relayData.metadata || {};

            await saveTransaction({
              relay,
              startTime: relayData.startTime,
              endTime: Date.now(),
              ...metadata,
              totalAmount: paymentDetails.amount,
              pricingType: paymentDetails.pricingType,
              promoName: paymentDetails.promoName || undefined,
            });
          }
          resetRelay(relay);
        }

        // 3. Jika ON dan ada durasi, set timer baru
        if (on && typeof duration === "number" && duration > 0) {
          const timer = setTimeout(() => {
            handleRelayTimeout(relay, broadcastFn);
          }, duration);

          updateRelayState(relay, {
            endTime: Date.now() + duration,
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
  });
};
