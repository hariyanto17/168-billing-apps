import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";

// Config imports
import { initializeFirebase } from "./config/firebase.js";
import { initializeSerialPort } from "./config/serial.js";
import { BROADCAST_INTERVAL, SERVER_PORT, SERVER_HOST, RELAY_COUNT } from "./config/constants.js";

// Service imports
import { initializeRelayState, getRelayState } from "./services/relayState.js";
import { loadStateFromFile, saveStateToFile } from "./services/relayService.js";
import { initializePrisma } from "./services/prismaService.js";

// Price calculator imports
import { calculateHourlyRate, calculateCurrentPayment } from "./priceCalculator.js";

// Socket handler imports
import { setupSocketHandlers } from "./socket/socketHandler.js";

// Route imports
import kasirApiRouter from "./routes/kasirApi.js";

// ===== INITIALIZE APP =====
const app = express();
app.use(cors());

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

// ===== HELPER FUNCTIONS =====

/**
 * Mengirimkan state publik ke semua client
 * State publik tidak mengandung timer object, hanya data yang aman dikirim
 * Tambahan: mengirim hourlyRate dan currentPayment untuk ditampilkan di frontend
 */
const getPublicState = () => {
  const state = {};
  const relayState = getRelayState();
  const now = Date.now();

  for (let i = 1; i <= RELAY_COUNT; i++) {
    const r = relayState[i];
    const hourlyRate = calculateHourlyRate(r.pricingTiers || []);
    
    // Hitung running time dalam detik
    const runningTimeSeconds = r.on && r.startTime ? Math.floor((now - r.startTime) / 1000) : 0;
    
    // Hitung current payment
    const paymentData = calculateCurrentPayment(
      r.metadata?.selectedPromoId || null,
      r.promos || [],
      runningTimeSeconds,
      hourlyRate
    );

    state[i] = {
      on: r.on,
      endTime: r.endTime,
      remaining: r.endTime ? Math.max(0, r.endTime - now) : 0,
      running: runningTimeSeconds * 1000, // konversi ke ms untuk konsistensi
      metadata: r.metadata,
      hourlyRate,
      currentPayment: paymentData.amount,
    };
  }
  return state;
};

/**
 * Broadcast state ke semua client yang terhubung
 */
const broadcast = () => {
  const state = getPublicState();
  console.log("   Broadcasting state:", state);
  for (let i = 1; i <= RELAY_COUNT; i++) {
    io.emit(`relay${i}Update`, state[i]);
  }
};

// ===== SETUP SOCKET HANDLERS =====
setupSocketHandlers(io, broadcast);

// ===== SETUP STATE PERSISTENCE =====
// Load state dari file saat startup
loadStateFromFile(broadcast);

// ===== SETUP API ROUTES =====
// Mount kasir offline-first API
app.use("/api/kasir", kasirApiRouter);

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "ok", message: "Server is running" });
});

// ===== SETUP BROADCAST LOOP =====
// Broadcast setiap X interval jika ada relay yang aktif
setInterval(() => {
  const relayState = getRelayState();
  const hasActiveTimer = Object.values(relayState).some((r) => r.on && r.endTime);
  if (hasActiveTimer) {
    broadcast();
  }
}, BROADCAST_INTERVAL);

// ===== START SERVER =====
httpServer.listen(SERVER_PORT, SERVER_HOST, () => {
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
