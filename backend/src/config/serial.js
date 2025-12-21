import { SerialPort } from "serialport";
import { DEFAULT_PORT, SERIAL_BAUD_RATE } from "./constants.js";

let port = null;

export const initializeSerialPort = () => {
  const portPath = process.env.SERIAL_PORT || DEFAULT_PORT;

  try {
    port = new SerialPort({
      path: portPath,
      baudRate: SERIAL_BAUD_RATE,
    });

    console.log(`Mencoba membuka serial port: ${portPath}`);

    port.on("open", () => console.log(`=> Serial port TERBUKA: ${portPath}`));
    port.on("error", (err) =>
      console.error("!!! Serial port ERROR:", err.message)
    );
    port.on("close", () => console.log("Serial port ditutup."));

    return port;
  } catch (err) {
    console.error("!!! Gagal inisialisasi serial port:", err.message);
    return null;
  }
};

export const getSerialPort = () => port;
