import { existsSync } from "fs";
import path from "path";
import env from "dotenv";
import { resolveRelayCount } from "../../../shared/utils/relayCount";

env.config();

export const CONFIGURED_RELAY_COUNT = resolveRelayCount(process.env.RELAY_COUNT);
export const ARDUINO_RELAY_COUNT = 15;
export const RELAY_COUNT = Math.min(
  CONFIGURED_RELAY_COUNT,
  ARDUINO_RELAY_COUNT
);
const stateFileCandidates = [
  path.resolve(process.cwd(), "data", "relay-state.json"),
  path.resolve(__dirname, "..", "..", "data", "relay-state.json"),
  path.resolve(__dirname, "..", "..", "..", "..", "data", "relay-state.json"),
];
export const STATE_FILE =
  stateFileCandidates.find((candidate) => existsSync(candidate)) ??
  stateFileCandidates[0];
export const BROADCAST_INTERVAL =
  Number(process.env.BROADCAST_INTERVAL) || 1000;
export const BUSINESS_TIMEZONE = process.env.BUSINESS_TIMEZONE || "Asia/Makassar";
export const DEFAULT_PORT = process.env.DEFAULT_PORT || "/dev/ttyRelay";
export const SERIAL_BAUD_RATE = Number(process.env.SERIAL_BAUD_RATE) || 115200;
export const SERVER_PORT = Number(process.env.SERVER_PORT) || 4000;
export const SERVER_HOST = (process.env.SERVER_HOST || "0.0.0.0").replace(
  /['";]/g,
  ""
);
export const mode = process.env.NODE_ENV || "production";

export const BROKEN_RELAY_1 = false;
export const BROKEN_RELAY_2 = false;
export const BROKEN_RELAY_3 = false;
export const BROKEN_RELAY_4 = false;
export const BROKEN_RELAY_5 = false;
export const BROKEN_RELAY_6 = false;
export const BROKEN_RELAY_7 = false;
export const BROKEN_RELAY_8 = false;