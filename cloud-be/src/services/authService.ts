import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { QueryResultRow } from "pg";
import { pool } from "../db/pool";

export type UserRole = "admin" | "employee";

interface UserRow extends QueryResultRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  is_active: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
}

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("JWT_SECRET must be set to at least 32 characters.");
  }
  return secret;
};

export const validateAuthConfig = () => {
  getJwtSecret();
};

export const authenticateUser = async (
  email: string,
  password: string,
  expectedRole: UserRole
) => {
  const result = await pool.query<UserRow>(
    `SELECT id, name, email, password_hash, role, is_active
     FROM app_users
     WHERE email = $1`,
    [email.trim().toLowerCase()]
  );
  const user = result.rows[0];

  if (!user || !user.is_active || user.role !== expectedRole) {
    return null;
  }

  if (!(await bcrypt.compare(password, user.password_hash))) {
    return null;
  }

  const token = jwt.sign(
    { role: user.role },
    getJwtSecret(),
    { subject: String(user.id), expiresIn: "12h" }
  );

  const authUser: AuthUser = {
    id: String(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.is_active,
  };

  return { token, user: authUser };
};

export const registerEmployee = async (
  name: string,
  email: string,
  password: string
) => {
  const passwordHash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO app_users (name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, 'employee', FALSE)`,
    [name.trim(), email.trim().toLowerCase(), passwordHash]
  );
};
