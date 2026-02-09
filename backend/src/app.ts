import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";

// Config imports
import {
  BROADCAST_INTERVAL,
  RELAY_COUNT,
  SERVER_HOST,
  SERVER_PORT,
} from "./config/constants";
import { initializeFirebase } from "./config/firebase";
import { initializeSerialPort } from "./config/serial";

// Service imports
import { startReservationCleanupCron } from "./services/cronService";
import { loadStateFromFile, saveStateToFile } from "./services/relayService";
import { getRelayState, initializeRelayState } from "./services/relayState";
import { initializePrinter, checkPrinterAvailable } from "./services/printer";

// Price calculator imports

// Socket handler imports
import { setupSocketHandlers } from "./socket/socketHandler";

// State helper imports
import { getPublicStateWithPayment } from "./utils/stateHelpers";

// Route imports
import printerRoutes from "./routes/printerRoutes";
import healthRoutes from "./routes/healthRoutes";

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
  transports: ["websocket", "polling"],
  allowEIO3: true,
});

// ===== INITIALIZATION =====
console.log("\n=== Starting Server Initialization ===\n");

// Initialize Firebase
initializeFirebase();

// Initialize Prisma PostgreSQL
// await initializePrisma();

// Initialize Serial Port
initializeSerialPort();

// Initialize Printer
initializePrinter();
if (checkPrinterAvailable()) {
  console.log("✅ Printer siap digunakan untuk transaksi.");
} else {
  console.log("⚠️  Printer tidak tersedia - transaksi akan tetap diproses tanpa print.");
}

// Initialize Relay State
initializeRelayState();

// Initialize Cron Jobs
startReservationCleanupCron();
// startTransactionSyncCron(); // Commented out - VIP backend endpoint not ready

// ===== HELPER FUNCTIONS =====

/**
 * Broadcast state ke semua client yang terhubung
 */
const broadcast = () => {
  const state = getPublicStateWithPayment(RELAY_COUNT);
  for (let i = 1; i <= RELAY_COUNT; i++) {
    io.emit(`relay${i}Update`, state[i]);
  }
};

// ===== API ROUTES =====
app.use("/api", printerRoutes);
app.use("/api", healthRoutes);

// ===== SETUP SOCKET HANDLERS =====
setupSocketHandlers(io, broadcast);

// ===== SETUP STATE PERSISTENCE =====
// Load state dari file saat startup
loadStateFromFile(broadcast, io);

// ===== SETUP BROADCAST LOOP =====
// Broadcast setiap X interval jika ada relay yang aktif
setInterval(() => {
  const relayState = getRelayState();
  const hasActiveTimer = Object.values(relayState).some(
    (r: any) => r.on && r.endTime
  );
  if (hasActiveTimer) {
    broadcast();
    // Simpan state ke file secara berkala untuk backup jika mati lampu
    saveStateToFile();
  }
}, BROADCAST_INTERVAL);

// ===== START SERVER =====
httpServer.listen(Number(SERVER_PORT), SERVER_HOST, () => {
  console.log(`\n✅ Server API berjalan di port ${SERVER_PORT}\n`);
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
