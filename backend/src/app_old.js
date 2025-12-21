import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import { SerialPort } from "serialport";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import fs from "fs";
import { fileURLToPath } from "url";
import { calculateFinalPayment } from "./priceCalculator.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STATE_FILE = path.join(__dirname, "..", "data", "relay-state.json");
import path from "path";

const app = express();
app.use(cors());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*", // Izinkan koneksi dari mana saja (frontend)
  },
});

// Cari port dari environment variable `SERIAL_PORT`, atau fallback
// ke port yang terdeteksi `/dev/cu.usbserial-10`.
// Gunakan `SERIAL_PORT=/dev/cu.usbserial-10 node ...` untuk menimpa.
// Pada Windows, port biasanya bernama 'COM3', 'COM4', dst.
const defaultPort = process.platform === "win32" ? "COM3" : "/dev/ttyUSB0";
const portPath = process.env.SERIAL_PORT || defaultPort;
const port = new SerialPort({
  path: portPath,
  baudRate: 115200,
});

// Handler error kosong untuk mencegah crash, tanpa log
// Kita kembalikan log-nya untuk debugging
console.log(`Mencoba membuka serial port: ${portPath}`);
port.on("open", () => console.log(`=> Serial port TERBUKA: ${portPath}`));
port.on("error", (err) => console.error("!!! Serial port ERROR:", err.message));
port.on("close", () => console.log("Serial port ditutup."));

// --- SETUP FIREBASE ---
const serviceAccountPath = "./serviceAccountKey.json";
let db = null;

if (fs.existsSync(serviceAccountPath)) {
  try {
    const serviceAccount = JSON.parse(
      fs.readFileSync(serviceAccountPath, "utf8")
    );
    initializeApp({
      credential: cert(serviceAccount),
    });
    db = getFirestore();
    console.log("=> Firebase Firestore terkoneksi.");
  } catch (error) {
    console.error("!!! Gagal inisialisasi Firebase:", error.message);
  }
} else {
  console.log(
    "=> Warning: serviceAccountKey.json tidak ditemukan. Fitur log Firestore non-aktif."
  );
}

const saveTransaction = async (data) => {
  if (!db) return;
  try {
    const {
      relay,
      startTime,
      endTime,
      totalAmount,
      pricingType,
      promoName,
      ...otherData
    } = data;
    const durationSeconds = Math.round((endTime - startTime) / 1000);
    await db.collection("transactions").add({
      ...otherData, // Menyimpan data tambahan (customerName, paymentType, dll)
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      createdAt: new Date(),
      totalAmount: totalAmount || 0,
      pricingType: pricingType || "unknown",
      promoName: promoName || undefined,
      durationSeconds,
    });
    console.log(
      `   [Firestore] Log tersimpan: Relay ${relay}, Durasi ${durationSeconds}s, Amount ${totalAmount} IDR, Type ${pricingType}${
        promoName ? ` (${promoName})` : ""
      }`
    );
  } catch (err) {
    console.error("   [Firestore] Gagal menyimpan log:", err.message, new Date());
  }
};

// ===== STATE PERSISTENCE HELPERS =====
// Simpan relayState ke file untuk recovery setelah restart
const saveStateToFile = () => {
  try {
    const dataDir = path.join(__dirname, "..", "data");
    // Buat folder data jika belum ada
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    // Simpan hanya data penting (exclude timer object)
    const stateToSave = {};
    for (let i = 1; i <= 8; i++) {
      const r = relayState[i];
      stateToSave[i] = {
        on: r.on,
        endTime: r.endTime,
        startTime: r.startTime,
        metadata: r.metadata,
        pricingTiers: r.pricingTiers,
        promos: r.promos,
      };
    }

    fs.writeFileSync(STATE_FILE, JSON.stringify(stateToSave, null, 2));
    console.log("   [State] Tersimpan ke file:", STATE_FILE);
  } catch (err) {
    console.error("   [State] Gagal menyimpan ke file:", err.message);
  }
};

// Load relayState dari file saat startup
const loadStateFromFile = () => {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const savedState = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
      console.log("   [State] File state ditemukan, melakukan recovery...");

      for (let i = 1; i <= 8; i++) {
        if (savedState[i]) {
          relayState[i].on = savedState[i].on;
          relayState[i].endTime = savedState[i].endTime;
          relayState[i].startTime = savedState[i].startTime;
          relayState[i].metadata = savedState[i].metadata;
          relayState[i].pricingTiers = savedState[i].pricingTiers || [];
          relayState[i].promos = savedState[i].promos || [];

          // Jika ada relay yang masih ON setelah crash, validasi dan set timer kembali
          if (relayState[i].on && relayState[i].endTime) {
            const now = Date.now();
            const remaining = relayState[i].endTime - now;

            if (remaining > 0) {
              console.log(
                `   [State] Relay ${i} masih aktif. Sisa waktu: ${Math.round(
                  remaining / 1000
                )}s`
              );
              // Set timer kembali dengan sisa waktu
              relayState[i].timer = setTimeout(() => {
                sendRelay(i, false).catch(() => {});
                if (relayState[i].startTime) {
                  const runningTimeSeconds = Math.round(
                    (Date.now() - relayState[i].startTime) / 1000
                  );
                  const paymentDetails = calculateFinalPayment(
                    relayState[i],
                    runningTimeSeconds
                  );
                  const metadata = relayState[i].metadata || {};
                  saveTransaction({
                    relay: i,
                    startTime: relayState[i].startTime,
                    endTime: Date.now(),
                    ...metadata,
                    totalAmount: paymentDetails.amount,
                    pricingType: paymentDetails.pricingType,
                    promoName: paymentDetails.promoName || undefined,
                  });
                }
                relayState[i].on = false;
                relayState[i].endTime = null;
                relayState[i].startTime = null;
                relayState[i].metadata = null;
                relayState[i].timer = null;
                saveStateToFile();
                broadcast();
              }, remaining);
            } else {
              // Waktu sudah habis, matikan relay
              console.log(
                `   [State] Relay ${i} waktu habis setelah crash, matikan.`
              );
              relayState[i].on = false;
              relayState[i].endTime = null;
              relayState[i].startTime = null;
              relayState[i].metadata = null;
            }
          }
        }
      }
      console.log("   [State] Recovery selesai.");
    }
  } catch (err) {
    console.error("   [State] Gagal load file state:", err.message);
  }
};

// State untuk menyimpan status relay dan timer
// Format: { 1: { on: false, endTime: null, timer: null, metadata: null, pricingTiers: [], promos: [] }, ... }
const relayState = {};
for (let i = 1; i <= 8; i++) {
  relayState[i] = {
    on: false,
    endTime: null,
    startTime: null,
    timer: null,
    metadata: null,
    pricingTiers: [],
    promos: [],
  };
}

// Load state dari file saat startup
loadStateFromFile();

// Helper untuk mengambil data state yang bersih (tanpa objek timer) untuk dikirim ke client
const getPublicState = () => {
  const state = {};
  const now = Date.now();
  for (let i = 1; i <= 8; i++) {
    const r = relayState[i];
    state[i] = {
      on: r.on,
      endTime: r.endTime,
      // Hitung sisa waktu dalam milidetik (0 jika tidak ada timer)
      remaining: r.endTime ? Math.max(0, r.endTime - now) : 0,
      running: r.on && r.startTime ? now - r.startTime : 0,
      metadata: r.metadata,
    };
  }
  return state;
};

// Broadcast status ke semua client yang terhubung
const broadcast = () => {
  const state = getPublicState();
  console.log("   Broadcasting state:", state);
  for (let i = 1; i <= 8; i++) {
    io.emit(`relay${i}Update`, state[i]);
  }
};

function sendRelay(relay, on) {
  return new Promise((resolve, reject) => {
    // Tambahkan pengecekan apakah port terbuka
    if (!port.isOpen) {
      return reject(new Error("Perintah gagal: Serial port tidak terbuka."));
    }
    if (relay < 1 || relay > 8) {
      return reject(new Error("Nomor relay harus 1..8"));
    }
    const cmd = `R${relay}_${on ? "ON" : "OFF"}\n`;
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
}

// Loop setiap 1 detik untuk update sisa waktu secara realtime
setInterval(() => {
  // Cek apakah ada relay yang sedang aktif dengan timer
  const hasActiveTimer = Object.values(relayState).some(
    (r) => r.on && r.endTime
  );
  // Jika ada, broadcast update agar frontend timer berjalan mundur
  if (hasActiveTimer) {
    broadcast();
  }
}, 1000);

io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  // Kirim status saat ini begitu client connect
  const state = getPublicState();
  for (let i = 1; i <= 8; i++) {
    socket.emit(`relay${i}Update`, state[i]);
  }

  // Listen event kontrol dari client
  socket.on("control_relay", async (data) => {
    console.log("=> Received 'control_relay' with data:", data);
    // Ambil field kontrol utama, sisanya dianggap metadata (customerName, paymentType, dll)
    const {
      relay,
      on,
      duration,
      pricingTiers = [],
      promos = [],
      selectedPromoId,
      ...clientMetadata
    } = data;

    if (!relayState[relay]) return; // Relay tidak valid

    try {
      // 1. Bersihkan timer lama jika ada
      if (relayState[relay].timer) {
        clearTimeout(relayState[relay].timer);
        relayState[relay].timer = null;
        // Jika timer dibatalkan manual (misal dimatikan sebelum waktu habis),
        // kita anggap selesai sekarang untuk logging (opsional, tergantung logika bisnis)
        // Di sini kita biarkan logika di bawah yang menangani logging saat status berubah jadi OFF
        relayState[relay].endTime = null;
      }

      // 2. Kirim perintah ke hardware
      await sendRelay(relay, on);
      relayState[relay].on = on;

      if (on) {
        if (!relayState[relay].startTime)
          relayState[relay].startTime = Date.now();
        // Simpan metadata dari client ke state agar bisa disimpan ke history saat mati nanti
        relayState[relay].metadata = {
          ...clientMetadata,
          selectedPromoId,
        };
        // Simpan pricing data untuk perhitungan nanti
        relayState[relay].pricingTiers = pricingTiers;
        relayState[relay].promos = promos;
      } else {
        // Jika dimatikan manual, simpan log dengan perhitungan amount
        if (relayState[relay].startTime) {
          const runningTimeSeconds = Math.round(
            (Date.now() - relayState[relay].startTime) / 1000
          );
          const paymentDetails = calculateFinalPayment(
            relayState[relay],
            runningTimeSeconds
          );
          const metadata = relayState[relay].metadata || {};
          saveTransaction({
            relay,
            startTime: relayState[relay].startTime,
            endTime: Date.now(),
            ...metadata,
            totalAmount: paymentDetails.amount,
            pricingType: paymentDetails.pricingType,
            promoName: paymentDetails.promoName || undefined,
          });
        }
        relayState[relay].startTime = null;
        relayState[relay].metadata = null;
      }

      // 3. Jika ON dan ada durasi, set timer baru
      if (on && typeof duration === "number" && duration > 0) {
        relayState[relay].endTime = Date.now() + duration;
        relayState[relay].timer = setTimeout(() => {
          // Waktu habis: matikan relay
          sendRelay(relay, false).catch(() => {});
          // Simpan log history dengan perhitungan amount
          if (relayState[relay].startTime) {
            const runningTimeSeconds = Math.round(
              (Date.now() - relayState[relay].startTime) / 1000
            );
            const paymentDetails = calculateFinalPayment(
              relayState[relay],
              runningTimeSeconds
            );
            const metadata = relayState[relay].metadata || {};
            saveTransaction({
              relay,
              startTime: relayState[relay].startTime,
              endTime: Date.now(),
              ...metadata,
              totalAmount: paymentDetails.amount,
              pricingType: paymentDetails.pricingType,
              promoName: paymentDetails.promoName || undefined,
            });
          }
          relayState[relay].on = false;
          relayState[relay].endTime = null;
          relayState[relay].startTime = null;
          relayState[relay].metadata = null;
          relayState[relay].timer = null;
          saveStateToFile();
          broadcast(); // Kabari client bahwa waktu habis
        }, duration);
      }

      // 4. Simpan state ke file
      saveStateToFile();

      // 5. Broadcast perubahan status ke semua client
      console.log("   Broadcasting changes now...");
      broadcast();
    } catch (err) {
      console.error("!!! Error in 'control_relay' handler:", err);
    }
  });
});

const PORT = process.env.PORT || 2104;
httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`Server API berjalan di port ${PORT}`);
});
