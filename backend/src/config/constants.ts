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
export const DEFAULT_PORT = process.env.DEFAULT_PORT || "/dev/ttyRelay";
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
export const mode = process.env.NODE_ENV || "production";

export const BROKEN_RELAY_1 = false;
export const BROKEN_RELAY_2 = true;
export const BROKEN_RELAY_3 = true;
export const BROKEN_RELAY_4 = false;
export const BROKEN_RELAY_5 = false;
export const BROKEN_RELAY_6 = false;
export const BROKEN_RELAY_7 = false;
export const BROKEN_RELAY_8 = false;