import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import dotenv from "dotenv";

// Config imports
import { initializeFirebase } from "./config/firebase";
import { initializeSerialPort } from "./config/serial";
import {
  BROADCAST_INTERVAL,
  SERVER_PORT,
  SERVER_HOST,
  RELAY_COUNT,
} from "./config/constants";

// Service imports
import { initializeRelayState, getRelayState } from "./services/relayState";
import { loadStateFromFile, saveStateToFile } from "./services/relayService";
import { startReservationCleanupCron } from "./services/cronService";

// Price calculator imports
import {
  calculateHourlyRate,
  calculateCurrentPayment,
} from "./services/priceCalculator";

// Socket handler imports
import { setupSocketHandlers } from "./socket/socketHandler";

// State helper imports
import { getPublicStateWithPayment } from "./utils/stateHelpers";
import { printerService } from "./services/printer";

// Route imports

// ===== INITIALIZE APP =====
const app = express();
app.use(cors());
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

// Initialize Relay State
initializeRelayState();

// Initialize Cron Jobs
startReservationCleanupCron();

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
  }
}, BROADCAST_INTERVAL);

printerService()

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
