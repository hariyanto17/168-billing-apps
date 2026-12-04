import "dotenv/config";
import { Pool } from "pg";

export const pool = new Pool({
  host: process.env.PGHOST || "/tmp",
  port: Number(process.env.PGPORT) || 5432,
  database: process.env.PGDATABASE || "api_relay_auth",
  user: process.env.PGUSER || process.env.USER || "postgres",
  password: process.env.PGPASSWORD || undefined,
  options: process.env.PGOPTIONS || undefined,
  connectionTimeoutMillis: 5000,
});

pool.on("error", (error) => {
  console.error("[PostgreSQL] Idle client error:", error);
});
