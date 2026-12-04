import env from "dotenv";

env.config();

export const BUSINESS_TIMEZONE = process.env.BUSINESS_TIMEZONE || "Asia/Makassar";
export const SERVER_PORT = Number(process.env.SERVER_PORT) || 4040;
export const SERVER_HOST = (process.env.SERVER_HOST || "127.0.0.1").replace(
  /['";]/g,
  ""
);