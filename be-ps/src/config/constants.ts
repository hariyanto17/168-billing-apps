import env from "dotenv";

env.config();

export const RELAY_COUNT = Number(process.env.RELAY_COUNT) || 8;
export const DEFAULT_PORT = process.env.DEFAULT_PORT || "/dev/ttyRelay";
export const SERIAL_BAUD_RATE = Number(process.env.SERIAL_BAUD_RATE) || 115200;
export const SERVER_PORT = Number(process.env.SERVER_PORT) || 3003;
export const SERVER_HOST = (process.env.SERVER_HOST || "0.0.0.0").replace(
    /['";]/g,
    "",
);
export const mode = process.env.NODE_ENV || "production";
