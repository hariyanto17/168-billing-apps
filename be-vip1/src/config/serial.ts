import { SerialPort } from "serialport";
import { DEFAULT_PORT, SERIAL_BAUD_RATE, mode } from "./constants";
import { logger } from "../utils/logger";

let port: SerialPort | null = null;

export const initializeSerialPort = (): SerialPort | null => {
  // Skip serial port initialization in development mode
  if (mode === "development") {
    console.log("[Serial] 🔧 Development mode - skipping serial port initialization");
    return null;
  }

  const portPath = DEFAULT_PORT;

  try {
    port = new SerialPort({
      path: portPath,
      baudRate: SERIAL_BAUD_RATE,
      autoOpen: true,
    });

    console.log(`Mencoba membuka serial port: ${portPath}`);

    port.on("open", () => console.log(`=> Serial port TERBUKA: ${portPath}`));
    port.on("error", async (err) => {
      logger.error("!!! Serial port ERROR:", err.message);
    });
    port.on("close", () => console.log("Serial port ditutup."));

    return port;
  } catch (err) {
    logger.error("!!! Gagal inisialisasi serial port:", (err as Error).message);
    return null;
  }
};

export const getSerialPort = (): SerialPort | null => port;
