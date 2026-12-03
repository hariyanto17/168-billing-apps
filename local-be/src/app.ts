import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";

// Config imports
import {
  BROADCAST_INTERVAL,
  SERVER_HOST,
  SERVER_PORT,
} from "./config/constants";
import { initializeSerialPort } from "./config/serial";

// Service imports
import { checkPrinterAvailable, initializePrinter } from "./services/printer";
import { loadStateFromFile, saveStateToFile } from "./services/relayService";

// Price calculator imports

// Socket handler imports
import { setupSocketHandlers } from "./socket/socketHandler";

// State helper imports
import { getPublicStateWithPayment } from "./utils/stateHelpers";

// Route imports
import authRoutes from "./routes/authRoutes";
import printerRoutes from "./routes/printerRoutes";
import { initializeDatabase } from "./db/initializeDatabase";
import { validateAuthConfig } from "./services/authService";
import {
  importLegacyRelayState,
  restoreBillingSessionLinks,
} from "./services/billingPersistence";

// ===== INITIALIZE APP =====
const app = express();
app.use(cors());
app.use(express.json());
dotenv.config();

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*",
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
  await initializeDatabase();
  const importedRelayCount = await importLegacyRelayState();
  if (importedRelayCount > 0) {
    console.info(`[Database] Imported ${importedRelayCount} legacy relay records.`);
  }

  // Initialize Serial Port
  await initializeSerialPort();

  // Initialize Printer
  initializePrinter();
  if (checkPrinterAvailable()) {
    console.log("✅ Printer siap digunakan untuk transaksi.");
  } else {
    console.log("⚠️  Printer tidak tersedia - transaksi akan tetap diproses tanpa print.");
  }

  // Initialize Relay State
  // initializeRelayState();

  // ===== HELPER FUNCTIONS =====

  /**
   * Broadcast state ke semua client yang terhubung
   */
  const broadcast = () => {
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

  // ===== SETUP SOCKET HANDLERS =====
  setupSocketHandlers(io, broadcast);

  // ===== SETUP STATE PERSISTENCE =====
  // Load state dari file saat startup (setelah serial port terbuka)
  await loadStateFromFile(broadcast, io);
  await restoreBillingSessionLinks();

  // ===== SETUP BROADCAST LOOP =====
  // Broadcast setiap X interval jika ada relay yang aktif
  setInterval(async () => {
    broadcast();
    saveStateToFile();
  }, BROADCAST_INTERVAL);

  // ===== START SERVER =====
  httpServer.listen(Number(SERVER_PORT), SERVER_HOST, () => {
    console.log(`\n✅ Local backend is running on http://${SERVER_HOST}:${SERVER_PORT}\n`);
  });

  // ===== GRACEFUL SHUTDOWN =====
  process.on("SIGINT", () => {
    console.log("\n=> Server shutting down...");
    saveStateToFile();
    process.exit(0);
  });

  process.on("SIGTERM", () => {
    console.log("\n=> Server shutting down...");
    saveStateToFile();
    process.exit(0);
  });
})().catch((error) => {
  console.error("[Startup] Application startup failed:", error);
  process.exit(1);
});
