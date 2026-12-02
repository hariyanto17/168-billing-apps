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
import { checkAndAutoTurnOnReservations, fetchAndStoreReservations } from "./services/reservationState";

// Price calculator imports

// Socket handler imports
import { setupSocketHandlers } from "./socket/socketHandler";

// State helper imports
import { getPublicStateWithPayment } from "./utils/stateHelpers";

// Route imports
import printerRoutes from "./routes/printerRoutes";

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

  // Fetch reservations from VIP-1 on startup
  console.log("\n=== Fetching reservations from VIP-1 ===\n");
  await fetchAndStoreReservations();

  // Start reservation fetch cron (every 15 minutes)
  const RESERVATION_FETCH_INTERVAL = 60 * 1000; // 1 minuteq
  setInterval(async () => {
    // console.log("\n=== Periodic: Fetching reservations from VIP-1 ===\n");
    await fetchAndStoreReservations();
  }, RESERVATION_FETCH_INTERVAL);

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
  app.use("/api", printerRoutes);

  // ===== SETUP SOCKET HANDLERS =====
  setupSocketHandlers(io, broadcast);

  // ===== SETUP STATE PERSISTENCE =====
  // Load state dari file saat startup (setelah serial port terbuka)
  await loadStateFromFile(broadcast, io);

  // ===== SETUP BROADCAST LOOP =====
  // Broadcast setiap X interval jika ada relay yang aktif
  setInterval(async () => {
    // Check for auto turn-on reservations FIRST (this may turn on relays)
    await checkAndAutoTurnOnReservations(broadcast, io);

    // THEN broadcast the updated state to all clients
    broadcast();
    saveStateToFile();
  }, BROADCAST_INTERVAL);

  // ===== START SERVER =====
  httpServer.listen(Number(SERVER_PORT), SERVER_HOST, () => {
    console.log(`\n✅ Server VIP-1 is running on http://${SERVER_HOST}:${SERVER_PORT}\n`);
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
})();
