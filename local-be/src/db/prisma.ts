import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const host = process.env.PGHOST;
const database = process.env.PGDATABASE;
const user = process.env.PGUSER;

if (!host || !database || !user) {
  throw new Error("Local Prisma requires PGHOST, PGDATABASE, and PGUSER.");
}

const adapter = new PrismaPg({
  host,
  port: Number(process.env.PGPORT) || 5432,
  database,
  user,
  password: process.env.PGPASSWORD || undefined,
  options: process.env.PGOPTIONS || undefined,
  connectionTimeoutMillis: 5000,
}, { schema: process.env.PGSCHEMA || "public" });

export const prisma = new PrismaClient({ adapter });
