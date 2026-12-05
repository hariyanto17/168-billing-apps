import env from "dotenv";
import { resolveRelayCount } from "../../../shared/utils/relayCount";

env.config();

export const BUSINESS_TIMEZONE = process.env.BUSINESS_TIMEZONE || "Asia/Makassar";
export const SERVER_PORT = Number(process.env.SERVER_PORT) || 4040;
export const SERVER_HOST = (process.env.SERVER_HOST || "127.0.0.1").replace(
  /['";]/g,
  ""
);

export const RELAY_COUNT = resolveRelayCount(process.env.RELAY_COUNT);