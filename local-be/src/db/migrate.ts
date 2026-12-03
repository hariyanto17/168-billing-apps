import { createHash } from "crypto";
import { readdir, readFile } from "fs/promises";
import path from "path";
import { Pool } from "pg";
import { pool } from "./pool";

const MIGRATIONS_DIRECTORY = path.join(__dirname, "migrations");
const MIGRATION_FILENAME = /^(\d{3,})_[a-z0-9_]+\.sql$/;
const MIGRATION_LOCK_NAME = "api-relay-local-be-migrations";

interface AppliedMigration {
  checksum: string;
}

type MigrationDatabase = Pick<Pool, "connect">;

export const runMigrations = async (
  database: MigrationDatabase = pool
): Promise<void> => {
  const client = await database.connect();
  let lockAcquired = false;

  try {
    await client.query("SELECT pg_advisory_lock(hashtext($1))", [
      MIGRATION_LOCK_NAME,
    ]);
    lockAcquired = true;

    await client.query(`
      CREATE TABLE IF NOT EXISTS local_schema_migrations (
        version TEXT PRIMARY KEY,
        filename TEXT NOT NULL UNIQUE,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const filenames = (await readdir(MIGRATIONS_DIRECTORY))
      .filter((filename) => MIGRATION_FILENAME.test(filename))
      .sort();

    for (const filename of filenames) {
      const match = MIGRATION_FILENAME.exec(filename);
      if (!match) {
        continue;
      }

      const version = match[1];
      const sql = await readFile(
        path.join(MIGRATIONS_DIRECTORY, filename),
        "utf8"
      );
      const checksum = createHash("sha256").update(sql).digest("hex");
      const applied = await client.query<AppliedMigration>(
        `SELECT checksum FROM local_schema_migrations WHERE version = $1`,
        [version]
      );

      if (applied.rowCount) {
        if (applied.rows[0].checksum !== checksum) {
          throw new Error(
            `Applied migration ${filename} has changed; add a new migration instead.`
          );
        }
        continue;
      }

      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          `INSERT INTO local_schema_migrations (version, filename, checksum)
           VALUES ($1, $2, $3)`,
          [version, filename, checksum]
        );
        await client.query("COMMIT");
        console.info(`[Database] Applied migration ${filename}`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    try {
      if (lockAcquired) {
        await client.query("SELECT pg_advisory_unlock(hashtext($1))", [
          MIGRATION_LOCK_NAME,
        ]);
      }
    } finally {
      client.release();
    }
  }
};
