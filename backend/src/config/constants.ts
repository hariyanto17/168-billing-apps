import path from "path";
import env from "dotenv";

env.config();

export const RELAY_COUNT = Number(process.env.RELAY_COUNT) || 8;
export const STATE_FILE = path.join(
  __dirname,
  "..",
  "..",
  "data",
  "relay-state.json"
);
export const BROADCAST_INTERVAL =
  Number(process.env.BROADCAST_INTERVAL) || 1000;
export const DEFAULT_PORT = process.env.DEFAULT_PORT || "/dev/tty.usbserial-10";
export const SERIAL_BAUD_RATE = Number(process.env.SERIAL_BAUD_RATE) || 115200;
export const FIREBASE_SERVICE_ACCOUNT =
  process.env.FIREBASE_SERVICE_ACCOUNT || "./serviceAccountKey.json";
export const SERVER_PORT = Number(process.env.SERVER_PORT) || 2104;
export const SERVER_HOST = (process.env.SERVER_HOST || "0.0.0.0").replace(
  /['";]/g,
  ""
);
export const MIN_TRANSACTION_AMOUNT =
  Number(process.env.MIN_TRANSACTION_AMOUNT) || 1000;
export const MIN_BILLABLE_MINUTES =
  Number(process.env.MIN_BILLABLE_MINUTES) || 10;
