import { RELAY_COUNT, mode } from "../config/constants";
import { getSerialPort } from "../config/serial";

export const sendRelay = (relayNumber: number, on: boolean): Promise<void> => {
  return new Promise((resolve, reject) => {
    // Skip hardware commands in development mode
    if (mode === "development") {
      console.log(`[Relay] 🔧 Development mode - mock relay ${relayNumber} ${on ? 'ON' : 'OFF'}`);
      return resolve();
    }

    const port = getSerialPort();

    if (!port || !port.isOpen) {
      return reject(new Error("Perintah gagal: Serial port tidak terbuka."));
    }

    if (relayNumber < 1 || relayNumber > RELAY_COUNT) {
      return reject(new Error(`Nomor relay harus 1..${RELAY_COUNT}`));
    }

    const cmd = `R${relayNumber}_${on ? "ON" : "OFF"}\n`;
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
};
