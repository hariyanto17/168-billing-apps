const { Pool } = require("pg");

const createDatabasePool = (database = process.env.PGDATABASE) => {
  if (!database) {
    throw new Error("A PostgreSQL database must be configured for integration tests.");
  }
  return new Pool({
    host: process.env.PGHOST || "/tmp",
    port: Number(process.env.PGPORT) || 5432,
    database,
    user: process.env.PGUSER || process.env.USER || "postgres",
    password: process.env.PGPASSWORD || undefined,
    options: process.env.PGOPTIONS || undefined,
  });
};

module.exports = { createDatabasePool };
