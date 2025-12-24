import { fileURLToPath } from "url";
import path from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const RELAY_COUNT = 8;
export const STATE_FILE = path.join(
  __dirname,
  "..",
  "..",
  "data",
  "relay-state.json"
);
export const BROADCAST_INTERVAL = 1000; // 1 detik
export const DEFAULT_PORT =
  process.platform === "win32" ? "COM3" : "/dev/billiard_relay";
export const SERIAL_BAUD_RATE = 115200;
export const FIREBASE_SERVICE_ACCOUNT = "./serviceAccountKey.json";
export const SERVER_PORT = process.env.PORT || 2104;
export const SERVER_HOST = "0.0.0.0";
export const MIN_TRANSACTION_AMOUNT = 1000; // minimal charged amount in IDR
export const MIN_BILLABLE_MINUTES = 10; // jika durasi < ini, amount boleh 0
