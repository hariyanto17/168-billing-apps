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
import { saveTransaction } from "./firebaseService";
import { logger } from "./logger";
import {
  getRelayState,
  resetRelay,
  setRelayTimer,
  updateRelayState,
  type RelayData,
} from "./relayState";
import { calculateFinalPayment } from "./priceCalculator";

export const saveStateToFile = (): void => {
  try {
    const dataDir = path.dirname(STATE_FILE);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const relayState = getRelayState();
    const stateToSave: Record<number, Partial<RelayData>> = {};

    for (let i = 1; i <= RELAY_COUNT; i++) {
      const r = relayState[i];
      if (!r) continue;
      stateToSave[i] = {
        on: r.on,
        endTime: r.endTime,
        startTime: r.startTime,
        metadata: r.metadata,
        pricingTiers: r.pricingTiers,
        promos: r.promos,
        pendingPayment: r.pendingPayment ?? null,
      };
    }

    // Atomic write: use temp file + rename to prevent corruption on power loss
    const tempFile = STATE_FILE + ".tmp";
    fs.writeFileSync(tempFile, JSON.stringify(stateToSave, null, 2));
    fs.renameSync(tempFile, STATE_FILE);

    console.log("[State] Tersimpan ke file (atomic):", STATE_FILE);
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

    for (let i = 1; i <= RELAY_COUNT; i++) {
      if (savedState[i]) {
        updateRelayState(i, {
          on: savedState[i].on,
          endTime: savedState[i].endTime,
          startTime: savedState[i].startTime,
          metadata: savedState[i].metadata,
          pricingTiers: savedState[i].pricingTiers || [],
          promos: savedState[i].promos || [],
          pendingPayment: savedState[i].pendingPayment || null,
        });

        // Recovery: jika ada relay yang masih ON setelah crash
        if (savedState[i].on && savedState[i].endTime) {
          const now = Date.now();
          const remaining = savedState[i].endTime - now;

          if (remaining > 0) {
            console.log(
              `   [State] Relay ${i} masih aktif. Sisa waktu: ${Math.round(
                remaining / 1000,
              )}s`,
            );

            // Nyalakan relay hardware secara fisik
            sendRelay(i, true)
              .then(() => {
                console.log(
                  `   [State] ✅ Relay ${i} berhasil dinyalakan kembali setelah mati lampu`
                );
              })
              .catch((err) => {
                logger.error(
                  `   [State] ❌ Gagal menyalakan relay ${i} setelah recovery: ${err.message}`
                );
              });

            // Set timer kembali dengan sisa waktu
            const timer = setTimeout(() => {
              handleRelayTimeout(i, broadcastFn, io);
            }, remaining);

            setRelayTimer(i, timer);
          } else {
            // Waktu sudah habis, matikan relay
            console.log(
              `   [State] Relay ${i} waktu habis setelah crash, matikan.`,
            );

            // Pastikan relay hardware mati
            sendRelay(i, false)
              .then(() => {
                console.log(
                  `   [State] ✅ Relay ${i} berhasil dimatikan (waktu habis)`
                );
              })
              .catch((err) => {
                logger.error(
                  `   [State] ❌ Gagal mematikan relay ${i}: ${err.message}`
                );
              });

            resetRelay(i);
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
  relayNumber: number,
  broadcastFn: () => void,
  io: Server,
): Promise<void> => {
  try {
    logger.info(`[Timeout] Relay ${relayNumber} timeout triggered, attempting to turn OFF...`);

    // Try to send OFF command with retry
    let hardwareSuccess = false;
    let retryCount = 0;

    while (retryCount < 3 && !hardwareSuccess) {
      try {
        await sendRelay(relayNumber, false);
        hardwareSuccess = true;
        logger.info(`[Timeout] Relay ${relayNumber} berhasil dimatikan`);
      } catch (err: any) {
        retryCount++;
        logger.error(
          `[Timeout] Retry ${retryCount}/3 - Gagal mematikan relay ${relayNumber}: ${err.message || err}`
        );
        if (retryCount < 3) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }
    }

    if (!hardwareSuccess) {
      logger.error(`[Timeout] CRITICAL - Relay ${relayNumber} gagal dimatikan setelah 3x retry. State akan di-reset tapi hardware mungkin masih ON!`);
    }

    const relayState = getRelayState();
    const relay = relayState[relayNumber];

    if (relay && relay.startTime) {
      const runningTimeSeconds = Math.round(
        (Date.now() - relay.startTime) / 1000,
      );
      const paymentDetails = calculateFinalPayment(relay, runningTimeSeconds);
      const metadata = relay.metadata || {};

      // Prevent client-provided metadata from overriding startTime/endTime
      const safeMetadata = { ...metadata };
      delete safeMetadata.startTime;
      delete safeMetadata.endTime;

      // Ambil tableId untuk dikirim balik, tapi hapus dari data transaksi
      const { tableId } = safeMetadata;
      delete safeMetadata.tableId;

      // Ensure amount is a valid number
      const computedAmount = Number.isFinite(Number(paymentDetails.amount))
        ? Number(paymentDetails.amount)
        : 0;
      // If running time is less than MIN_BILLABLE_MINUTES, allow zero amount (warm-up/short usage)
      const runningSeconds = Math.round((Date.now() - relay.startTime) / 1000);
      const finalAmount =
        runningSeconds >= MIN_BILLABLE_MINUTES * 60
          ? Math.max(computedAmount, MIN_TRANSACTION_AMOUNT)
          : computedAmount;

      const dataToSave = {
        relay: relayNumber,
        startTime: relay.startTime,
        endTime: Date.now(),
        ...safeMetadata,
        totalAmount: finalAmount,
        pricingType: paymentDetails.pricingType,
        promoName: paymentDetails.promoName || undefined,
        tableNumber: tableId,
        paymentType:
          metadata.paymentOption === "later" ? "bb" : metadata.paymentType,
      };

      await saveTransaction(dataToSave);

      resetRelay(relayNumber);
    }

    saveStateToFile();
    broadcastFn();
  } catch (err) {
    logger.error(
      `!!! Error handling relay ${relayNumber} timeout:`,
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
