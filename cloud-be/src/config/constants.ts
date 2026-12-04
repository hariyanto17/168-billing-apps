import env from "dotenv";

env.config();

export const BUSINESS_TIMEZONE = process.env.BUSINESS_TIMEZONE || "Asia/Makassar";
export const SERVER_PORT = Number(process.env.SERVER_PORT) || 4040;
export const SERVER_HOST = (process.env.SERVER_HOST || "127.0.0.1").replace(
  /['";]/g,
  ""
);

const configuredMaxTableCount = process.env.MAX_TABLE_COUNT;
export const MAX_TABLE_COUNT =
  configuredMaxTableCount === undefined || configuredMaxTableCount === ""
    ? 16
    : Number(configuredMaxTableCount);

if (!Number.isSafeInteger(MAX_TABLE_COUNT) || MAX_TABLE_COUNT < 1) {
  throw new Error("MAX_TABLE_COUNT must be a positive integer.");
}