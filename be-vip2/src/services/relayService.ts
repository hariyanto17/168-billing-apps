import fs from "fs";
import path from "path";
import { Server } from "socket.io";
import {
  BROKEN_RELAY_1,
  BROKEN_RELAY_2,
  BROKEN_RELAY_3,
  BROKEN_RELAY_4,
  BROKEN_RELAY_5,
  BROKEN_RELAY_6,
  BROKEN_RELAY_7,
  BROKEN_RELAY_8,
  MIN_BILLABLE_MINUTES,
  MIN_TRANSACTION_AMOUNT,
  RELAY_COUNT,
  STATE_FILE,
  mode,
} from "../config/constants";
import { getSerialPort } from "../config/serial";
import { logger } from "./logger";
import { calculateFinalPayment } from "./priceCalculator";
import {
  getRelayState,
  resetRelay,
  setRelayTimer,
  updateRelayState,
} from "./relayState";
import { saveTransaction } from "./vip1ApiService";
import { controlVip1Relay } from "./vip1RelayApi";
import { controlPsRelay } from "./psRelayApi";
import { getSafeDate } from "../../../shared/utils/getSafeDate";

export const saveStateToFile = (): void => {
  try {
    const dataDir = path.dirname(STATE_FILE);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const relayState = getRelayState();
    // relayState is already serializable and does not contain 'timer', so no destructure needed
    const serializableState = relayState;
    // Atomic write: use temp file + rename to prevent corruption on power loss
    const tempFile = STATE_FILE + ".tmp";
    fs.writeFileSync(tempFile, JSON.stringify(serializableState, null, 2));
    fs.renameSync(tempFile, STATE_FILE);

    // console.log("[State] Tersimpan ke file (atomic):", STATE_FILE);
  } catch (err) {
    logger.error("[State] Gagal simpan file state:", (err as Error).message);
  }
};

export const loadStateFromFile = (
  broadcastFn: () => void,
  io: Server,
): void => {
  try {
    if (!fs.existsSync(STATE_FILE)) {
      return;
    }

    const savedState = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    console.log("   [State] File state ditemukan, melakukan recovery...");

    for (const key in savedState) {
      if (savedState[key]) {
        const relayNumber = savedState[key].relay;
        if (!relayNumber) continue;

        updateRelayState(key, {
          on: savedState[key].on,
          endTime: getSafeDate(savedState[key].endTime),
          startTime: getSafeDate(savedState[key].startTime),
          pricingTiers: savedState[key].pricingTiers || [],
          promos: savedState[key].promos || [],
          customerName: savedState[key].customerName,
          tableId: savedState[key].tableId,
          relay: savedState[key].relay,
          location: savedState[key].location,
          promoId: savedState[key].promoId,
          paymentType: savedState[key].paymentType,
          paymentOption: savedState[key].paymentOption,
          cashierName: savedState[key].cashierName,
        });

        // Recovery: jika ada relay yang masih ON setelah crash
        if (savedState[key].on && savedState[key].endTime) {
          const now = Date.now();
          console.log('savedState[key].endTime', savedState[key].endTime)
          const remaining = new Date(savedState[key].endTime).getTime() - now;

          if (remaining > 0) {
            console.log(
              `   [State] Relay ${key} masih aktif. Sisa waktu: ${Math.round(
                remaining / 1000,
              )}s`,
            );

            // Nyalakan relay hardware secara fisik
            sendRelay(relayNumber, true)
              .then(() => {
                console.log(
                  `   [State] ✅ Relay ${key} berhasil dinyalakan kembali setelah mati lampu`
                );
              })
              .catch((err) => {
                logger.error(
                  `   [State] ❌ Gagal menyalakan relay ${key} setelah recovery: ${err.message}`
                );
              });

            // Set timer kembali dengan sisa waktu
            const timer = setTimeout(() => {
              handleRelayTimeout(key, broadcastFn, io);
            }, remaining);

            setRelayTimer(key, timer);
          } else {
            // Waktu sudah habis, matikan relay
            console.log(
              `   [State] Relay ${key} waktu habis setelah crash, matikan.`,
            );

            // Pastikan relay hardware mati
            sendRelay(relayNumber, false)
              .then(() => {
                console.log(
                  `   [State] ✅ Relay ${key} berhasil dimatikan (waktu habis)`
                );
              })
              .catch((err) => {
                logger.error(
                  `   [State] ❌ Gagal mematikan relay ${key}: ${err.message}`
                );
              });

            resetRelay(key);
          }
        }
      }
    }
    console.log("   [State] Recovery selesai.");

    // Broadcast state setelah recovery untuk update frontend
    broadcastFn();
  } catch (err) {
    logger.error("   [State] Gagal load file state:", (err as Error).message);
  }
};

export const handleRelayTimeout = async (
  key: string,
  broadcastFn: () => void,
  io: Server,
): Promise<void> => {
  try {
    const relayState = getRelayState();
    const relay = relayState[key];
    if (!relay) return;
    const { relay: relayNumber } = relay;

    logger.info(`[Timeout] Relay ${key} timeout triggered, attempting to turn OFF...`);

    // Check if this is a VIP-1 or PS relay - if so, call respective API instead of local hardware
    const relayLocation = relay.location || 'vip2';
    let hardwareSuccess = false;

    if (relayLocation === 'vip1') {
      // Call VIP-1 API to turn off relay
      logger.info(`[Timeout] VIP-1 relay detected, calling VIP-1 API to turn OFF relay ${relayNumber}`);
      const result = await controlVip1Relay(relayNumber, false);
      hardwareSuccess = result.success;
      if (hardwareSuccess) {
        logger.info(`[Timeout] VIP-1 relay ${relayNumber} berhasil dimatikan via API`);
      } else {
        logger.error(`[Timeout] Gagal mematikan VIP-1 relay ${relayNumber}: ${result.message}`);
      }
    } else if (relayLocation === 'ps') {
      // Call PS API to turn off relay
      logger.info(`[Timeout] PS relay detected, calling PS API to turn OFF relay ${relayNumber}`);
      const result = await controlPsRelay(relayNumber, false);
      hardwareSuccess = result.success;
      if (hardwareSuccess) {
        logger.info(`[Timeout] PS relay ${relayNumber} berhasil dimatikan via API`);
      } else {
        logger.error(`[Timeout] Gagal mematikan PS relay ${relayNumber}: ${result.message}`);
      }
    } else {
      // Local VIP-2 relay - use local hardware
      let retryCount = 0;
      while (retryCount < 3 && !hardwareSuccess) {
        try {
          await sendRelay(relayNumber, false);
          hardwareSuccess = true;
          logger.info(`[Timeout] Relay ${key} berhasil dimatikan`);
        } catch (err: any) {
          retryCount++;
          logger.error(
            `[Timeout] Retry ${retryCount}/3 - Gagal mematikan relay ${key}: ${err.message || err}`
          );
          if (retryCount < 3) {
            await new Promise(resolve => setTimeout(resolve, 500));
          }
        }
      }
    }

    if (!hardwareSuccess) {
      logger.error(`[Timeout] CRITICAL - Relay ${key} gagal dimatikan setelah 3x retry. State akan di-reset tapi hardware mungkin masih ON!`);
    }

    if (relay && relay.startTime) {
      console.log('[Timeout] Full relay data:', JSON.stringify(relay));
      let startTimeNum: number;
      console.log('[Timeout] startTime type:', typeof relay.startTime, 'value:', relay.startTime);
      if (typeof relay.startTime === 'number') {
        startTimeNum = relay.startTime;
      } else if (typeof relay.startTime === 'string') {
        // Try to parse as int, fallback to Date.parse
        startTimeNum = Number.isNaN(Number(relay.startTime)) ? Date.parse(relay.startTime) : Number(relay.startTime);
      } else if (relay.startTime instanceof Date) {
        // Handle Date object
        startTimeNum = relay.startTime.getTime();
      } else {
        logger.warn(`[Timeout] Unknown startTime type for relay ${key}:`, typeof relay.startTime);
        startTimeNum = Date.now(); // fallback to now, will result in 0 seconds
      }
      console.log('[Timeout] startTimeNum:', startTimeNum, 'Date.now():', Date.now());
      const runningTimeSeconds = Math.round(
        (Date.now() - startTimeNum) / 1000,
      );
      const paymentDetails = calculateFinalPayment(relay, runningTimeSeconds);

      // Ensure amount is a valid number
      const computedAmount = Number.isFinite(Number(paymentDetails.amount))
        ? Number(paymentDetails.amount)
        : 0;

      // Get promoId from either selectedPromoId or promoId
      const activePromoId = (relay as any).selectedPromoId || relay.promoId || null;
      const promos = relay.promos || [];

      // Find the promo to get its price
      const selectedPromo = activePromoId ? promos.find((p: any) => p.id === activePromoId) : null;
      const promoPrice = selectedPromo ? selectedPromo.price : 0;

      // Use promo price if selected, otherwise use calculated price
      const finalAmount = selectedPromo ? promoPrice : (
        runningTimeSeconds >= MIN_BILLABLE_MINUTES * 60
          ? Math.max(computedAmount, MIN_TRANSACTION_AMOUNT)
          : computedAmount
      );

      const dataToSave = {
        customerName: relay.customerName,
        switch: relay.relay,
        startTime: relay.startTime,
        endTime: new Date(),
        paymentType: relay.paymentType,
        paymentOption: relay.paymentOption,
        tableId: relay.tableId ?? key,
        totalAmount: finalAmount,
        promoId: activePromoId,
        pricingType: activePromoId ? 'promo' : 'hourly',
        cashierName: relay.cashierName,
        durationSeconds: runningTimeSeconds,
        location: relay.location,
      }
      console.log('dataToSave relay service', dataToSave)
      await saveTransaction(dataToSave);

      resetRelay(key);
    }

    saveStateToFile();
    broadcastFn();
  } catch (err) {
    logger.error(
      `!!! Error handling relay ${key} timeout:`,
      (err as Error).message,
    );
  }
};

export const sendRelay = (relayNumber: number, on: boolean): Promise<void> => {
  console.log("relayNumber", relayNumber);
  return new Promise((resolve, reject) => {
    // Skip hardware commands in development mode
    if (mode === "development") {
      console.log(`[Relay] 🔧 Development mode - mock relay ${relayNumber} ${on ? 'ON' : 'OFF'}`);
      return resolve();
    }

    const port = getSerialPort();

    if (!port || !port.isOpen) {
      logger.error(`[Hardware] Serial port tidak terbuka untuk relay ${relayNumber}`);
      return reject(new Error("Perintah gagal: Serial port tidak terbuka."));
    }

    if (relayNumber < 1 || relayNumber > RELAY_COUNT) {
      return reject(new Error(`Nomor relay harus 1..${RELAY_COUNT}`));
    }

    const brokenRelays = [
      BROKEN_RELAY_1,
      BROKEN_RELAY_2,
      BROKEN_RELAY_3,
      BROKEN_RELAY_4,
      BROKEN_RELAY_5,
      BROKEN_RELAY_6,
      BROKEN_RELAY_7,
      BROKEN_RELAY_8,
    ];

    let targetRelay = relayNumber;
    if (brokenRelays[relayNumber - 1]) {
      targetRelay = relayNumber + RELAY_COUNT;
      console.log(
        `   [Hardware] Relay ${relayNumber} rusak, switch ke ${targetRelay}`,
      );
    }

    const cmd = `R${targetRelay}_${on ? "ON" : "OFF"}\n`;
    console.log(`   Mengirim perintah: ${cmd.trim()}`);

    port.write(cmd, (err) => {
      if (err) {
        console.error("   port.write callback error:", err);
        return reject(err);
      }
      console.log("   port.write berhasil.");
      resolve();
    });
  });
};
