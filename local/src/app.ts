import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { existsSync } from "node:fs";
import { createServer } from "http";
import path from "node:path";
import { Server } from "socket.io";

// Config imports
import {
  ARDUINO_RELAY_COUNT,
  BROADCAST_INTERVAL,
  CONFIGURED_RELAY_COUNT,
  SERVER_HOST,
  SERVER_PORT,
} from "./config/constants";
import { isHardwareDisabled } from "./config/hardwareMode";
import { closeSerialPort, initializeSerialPort } from "./config/serial";

// Service imports
import { checkPrinterAvailable, initializePrinter } from "./services/printer";
import { loadStateFromFile, saveStateToFile } from "./services/relayService";

// Price calculator imports

// Socket handler imports
import { isAllowedSocketOrigin, setupSocketHandlers } from "./socket/socketHandler";

// State helper imports
import { getPublicStateWithPayment } from "./utils/stateHelpers";

// Route imports
import authRoutes from "./routes/authRoutes";
import printerRoutes from "./routes/printerRoutes";
import productRoutes from "./routes/productRoutes";
import syncRoutes from "./routes/syncRoutes";
import tableRoutes from "./routes/tableRoutes";
import transactionRoutes from "./routes/transactionRoutes";
import financeRoutes from "./routes/financeRoutes";
import { initializeDatabase } from "./db/initializeDatabase";
import { validateAuthConfig } from "./services/authService";
import {
  importLegacyRelayState,
  restoreBillingSessionLinks,
} from "./services/billingPersistence";
import { recoverBillingSessions } from "./services/billingRecovery";
import { startAuthorizationSync } from "./services/authService";
import { startSyncWorker, stopSyncWorker } from "./services/syncWorker";
import { createSleepPreventionController } from "./services/sleepPrevention";
import { getRelayState } from "./services/relayState";
import { createRelayWarningFlasher } from "./services/relayWarningFlasher";

const sleepPrevention = createSleepPreventionController();
const BILLING_RECOVERY_RETRY_MS = 5000;

// ===== INITIALIZE APP =====
const app = express();
const localFrontendOrigins = process.env.LOCAL_FE_ORIGIN
  ? [process.env.LOCAL_FE_ORIGIN]
  : [
      `http://127.0.0.1:${SERVER_PORT}`,
      `http://localhost:${SERVER_PORT}`,
    ];
const frontendDist = path.resolve(process.cwd(), "dist/client");
const frontendIndex = path.join(frontendDist, "index.html");

if (process.env.NODE_ENV === "production" && !existsSync(frontendIndex)) {
  throw new Error(`Local frontend build is missing: ${frontendIndex}`);
}

app.use(
  cors({
    origin: localFrontendOrigins,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json());
dotenv.config();

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: localFrontendOrigins,
    credentials: true,
  },
  allowRequest: (request, callback) => {
    callback(
      null,
      isAllowedSocketOrigin(
        request.headers.origin,
        localFrontendOrigins,
        request.headers["sec-fetch-site"] === "same-origin"
      )
    );
  },
  transports: ["polling", "websocket"],  // Prioritize polling for better compatibility
  allowEIO3: true,
  pingInterval: 25000,   // Ping every 25 seconds
  pingTimeout: 20000,    // Wait 20 seconds for pong
  httpCompression: {
    threshold: 1024,     // Compress payloads larger than 1KB
  },
});

// ===== INITIALIZATION =====
(async () => {
  console.log("\n=== Starting Server Initialization ===\n");

  validateAuthConfig();
  if (CONFIGURED_RELAY_COUNT > ARDUINO_RELAY_COUNT) {
    console.warn(
      `[Hardware] RELAY_COUNT=${CONFIGURED_RELAY_COUNT} exceeds Arduino's ${ARDUINO_RELAY_COUNT}-channel limit; exposing only ${ARDUINO_RELAY_COUNT} relays.`
    );
  }
  await initializeDatabase();
  const importedRelayCount = await importLegacyRelayState();
  if (importedRelayCount > 0) {
    console.info(`[Database] Imported ${importedRelayCount} legacy relay records.`);
  }

  if (isHardwareDisabled()) {
    console.info("[Hardware] Initialization disabled by Development configuration.");
  } else {
    await initializeSerialPort();
    initializePrinter();
    if (checkPrinterAvailable()) {
      console.log("✅ Printer siap digunakan untuk transaksi.");
    } else {
      console.log("⚠️  Printer tidak tersedia - transaksi akan tetap diproses tanpa print.");
    }
  }

  // Initialize Relay State
  // initializeRelayState();

  // ===== HELPER FUNCTIONS =====

  /**
   * Broadcast state ke semua client yang terhubung
   */
  const broadcast = () => {
    sleepPrevention.setActive(
      Object.values(getRelayState()).some(
        (relay) => relay.on || Boolean(relay.billingSessionId)
      )
    );
    const state = getPublicStateWithPayment();
    // Loop melalui setiap tableId dalam state
    for (const tableId in state) {
      // Pastikan itu adalah properti milik objek itu sendiri
      if (Object.prototype.hasOwnProperty.call(state, tableId)) {
        // Kirim event dengan nama tableId dan payload state untuk meja tersebut
        io.emit(tableId, state[tableId]);
      }
    }
  };

  // ===== API ROUTES =====
  app.use("/api", authRoutes);
  app.use("/api", printerRoutes);
  app.use("/api", productRoutes);
  app.use("/api", financeRoutes);
  app.use("/api", syncRoutes);
  app.use("/api", tableRoutes);
  app.use("/api", transactionRoutes);

  if (existsSync(frontendIndex)) {
    app.use(express.static(frontendDist));
    app.use((request, response, next) => {
      if (
        request.method !== "GET" ||
        request.path.startsWith("/api") ||
        path.extname(request.path)
      ) {
        next();
        return;
      }

      response.sendFile(frontendIndex, (error) => {
        if (error) next(error);
      });
    });
  }

  // ===== SETUP SOCKET HANDLERS =====
  setupSocketHandlers(io, broadcast);
  const authorizationSyncTimer = startAuthorizationSync();
  startSyncWorker();

  // ===== SETUP STATE PERSISTENCE =====
  // Load state dari file saat startup (setelah serial port terbuka)
  await loadStateFromFile(broadcast, io);
  await restoreBillingSessionLinks();
  const relayWarningFlasher = createRelayWarningFlasher();
  relayWarningFlasher.start();

  // ===== SETUP BROADCAST LOOP =====
  // Broadcast setiap X interval jika ada relay yang aktif
  setInterval(async () => {
    broadcast();
    saveStateToFile();
  }, BROADCAST_INTERVAL);

  // ===== START SERVER =====
  let billingRecoveryInProgress = false;
  let billingRecoveryComplete = false;
  let billingRecoveryTimer: NodeJS.Timeout | null = null;
  const recoverBillingSessionsWhenReady = async (): Promise<void> => {
    if (billingRecoveryInProgress || billingRecoveryComplete) return;
    billingRecoveryInProgress = true;
    try {
      await recoverBillingSessions(broadcast, io);
      billingRecoveryComplete = true;
      console.info("[Recovery] Billing session recovery completed.");
    } catch (error) {
      console.error(
        "[Recovery] Billing session recovery deferred; retrying while hardware reconnects:",
        error
      );
      billingRecoveryTimer = setTimeout(
        () => void recoverBillingSessionsWhenReady(),
        BILLING_RECOVERY_RETRY_MS
      );
    } finally {
      billingRecoveryInProgress = false;
    }
  };

  httpServer.listen(Number(SERVER_PORT), SERVER_HOST, () => {
    console.log(`\n✅ Local backend is running on http://${SERVER_HOST}:${SERVER_PORT}\n`);
    void recoverBillingSessionsWhenReady();
  });

  // ===== GRACEFUL SHUTDOWN =====
  const shutdown = async () => {
    console.log("\n=> Server shutting down...");
    clearInterval(authorizationSyncTimer);
    if (billingRecoveryTimer) clearTimeout(billingRecoveryTimer);
    stopSyncWorker();
    sleepPrevention.stop();
    await relayWarningFlasher.stop();
    saveStateToFile();
    try {
      await closeSerialPort();
    } catch (error) {
      console.error("[Shutdown] Failed to close Arduino serial port:", error);
    }
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
})().catch((error) => {
  console.error("[Startup] Application startup failed:", error);
  process.exit(1);
});
