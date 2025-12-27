import { SerialPort } from "serialport";
import { DEFAULT_PORT, SERIAL_BAUD_RATE } from "./constants";

let port: SerialPort | null = null;

export const initializeSerialPort = (): SerialPort | null => {
  const portPath = DEFAULT_PORT;

  try {
    port = new SerialPort({
      path: portPath,
      baudRate: SERIAL_BAUD_RATE,
    });

    console.log(`Mencoba membuka serial port: ${portPath}`);

    port.on("open", () => console.log(`=> Serial port TERBUKA: ${portPath}`));
    port.on("error", async (err) => {
      console.error("!!! Serial port ERROR:", err.message);
      try {
        const ports = await SerialPort.list();
        console.log("\n[INFO] Port yang tersedia di sistem:");
        ports.forEach((p) =>
          console.log(` - ${p.path} (${p.manufacturer || "Unknown"})`)
        );
        console.log("");
      } catch (e) {}
    });
    port.on("close", () => console.log("Serial port ditutup."));

    return port;
  } catch (err) {
    console.error(
      "!!! Gagal inisialisasi serial port:",
      (err as Error).message
    );
    return null;
  }
};

export const getSerialPort = (): SerialPort | null => port;
