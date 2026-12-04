import "dotenv/config";
import bcrypt from "bcryptjs";
import { pool } from "../db/pool";

const createInitialAdmin = async (): Promise<void> => {
  const password = process.env.CLOUD_BOOTSTRAP_ADMIN_PASSWORD;
  const email = (process.env.CLOUD_BOOTSTRAP_ADMIN_EMAIL || "admin@local.test")
    .trim()
    .toLowerCase();
  if (!password || password.length < 12 || password.length > 128) {
    throw new Error(
      "Set CLOUD_BOOTSTRAP_ADMIN_PASSWORD to a 12-128 character password before creating the Cloud administrator."
    );
  }

  const migration = await pool.query(
    "SELECT 1 FROM cloud_schema_migrations WHERE version = '002'"
  );
  if (!migration.rowCount) {
    throw new Error("Cloud authentication migrations must be applied before account setup.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    `INSERT INTO app_users (name, email, password_hash, role, is_active)
     VALUES ('Cloud Administrator', $1, $2, 'admin', TRUE)
     ON CONFLICT (email) DO NOTHING`,
    [email, passwordHash]
  );
  console.info(
    result.rowCount
      ? "Cloud administrator account created."
      : "Cloud administrator account already exists; left unchanged."
  );
};

createInitialAdmin()
  .catch((error: unknown) => {
    console.error(
      `[Auth] Initial administrator setup failed (${error instanceof Error ? error.message : "unknown error"}).`
    );
    process.exitCode = 1;
  })
  .finally(async () => pool.end());
