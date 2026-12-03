import "dotenv/config";
import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { initializeDatabase } from "../db/initializeDatabase";
import { pool } from "../db/pool";

const accounts = [
  { name: "Admin", email: "admin@local.test", role: "admin" },
  { name: "Employee", email: "employee@local.test", role: "employee" },
] as const;

const createInitialAccounts = async () => {
  await initializeDatabase();

  for (const account of accounts) {
    const password = randomBytes(24).toString("base64url");
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query<{ email: string }>(
      `INSERT INTO app_users (name, email, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (email) DO NOTHING
       RETURNING email`,
      [account.name, account.email, passwordHash, account.role]
    );

    if (result.rowCount) {
      console.log(`${account.role} account created: ${account.email}`);
      console.log(`Temporary password: ${password}`);
    } else {
      console.log(`${account.role} account already exists; left unchanged.`);
    }
  }
};

createInitialAccounts()
  .catch((error) => {
    console.error("[Auth] Could not create initial accounts:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
