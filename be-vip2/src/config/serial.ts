import { SerialPort } from "serialport";
import { DEFAULT_PORT, SERIAL_BAUD_RATE, mode } from "./constants";
import { logger } from "../services/logger";

let port: SerialPort | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;
let reconnectAttempts = 0;
const MAX_RECONNECT_DELAY = 30000; // 30 seconds max

const attemptReconnect = () => {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
  }

  reconnectAttempts++;
  // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 30s (max)
  const delay = Math.min(1000 * Math.pow(2, reconnectAttempts - 1), MAX_RECONNECT_DELAY);

  logger.info(`[Serial] Attempting reconnect in ${delay}ms (attempt ${reconnectAttempts})...`);

  reconnectTimer = setTimeout(() => {
    logger.info(`[Serial] Reconnect attempt ${reconnectAttempts}...`);
    initializeSerialPort();
  }, delay);
};

export const initializeSerialPort = async (): Promise<SerialPort | null> => {
  // Skip serial port initialization in development mode
  if (mode === "development") {
    console.log("[Serial] 🔧 Development mode - skipping serial port initialization");
    return null;
  }

  // If port is already open, return immediately
  if (port && port.isOpen) {
    return port;
  }

  const portPath = DEFAULT_PORT;

  return new Promise((resolve) => {
    let resolved = false;

    const doInit = () => {
      try {
        // Close existing port if any
        if (port && port.isOpen) {
          try {
            port.removeAllListeners();
            port.close();
          } catch (e) {
            // Ignore close errors
          }
        }

        port = new SerialPort({
          path: portPath,
          baudRate: SERIAL_BAUD_RATE,
          autoOpen: true,
        });

        console.log(`Mencoba membuka serial port: ${portPath}`);

        port.on("open", () => {
          if (resolved) return;
          resolved = true;
          console.log(`=> Serial port TERBUKA: ${portPath}`);
          reconnectAttempts = 0; // Reset counter on successful connection
          if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
          }
          resolve(port);
        });

        port.on("error", async (err) => {
          logger.error("[Serial] Serial port ERROR: " + (err.message || err));
          // Don't attempt reconnect on error, wait for close event or resolve
          if (!resolved) {
            resolved = true;
            resolve(null);
          }
        });

        port.on("close", () => {
          logger.warn("Serial port ditutup, akan mencoba reconnect...");
          if (!resolved) {
            resolved = true;
            resolve(null);
          }
          attemptReconnect();
        });
      } catch (err) {
        if (!resolved) {
          resolved = true;
          logger.error("!!! Gagal inisialisasi serial port:", (err as Error).message);
          attemptReconnect();
          resolve(null);
        }
      }
    };

    // Small delay to allow any previous port to fully close
    setTimeout(doInit, 500);
  });
};

export const getSerialPort = (): SerialPort | null => port;
