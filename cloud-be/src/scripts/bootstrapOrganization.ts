import "dotenv/config";
import { randomUUID } from "crypto";
import { pool } from "../db/pool";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const adminPermissions = [
  "relay:control",
  "table:transfer",
  "transaction:resolve",
  "users:manage",
  "devices:manage",
  "printer:manage",
  "pricing:manage",
  "reports:read",
];

const required = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} must be explicitly provided.`);
  return value;
};

const bootstrapOrganization = async (): Promise<void> => {
  const organizationId = required("CLOUD_BOOTSTRAP_ORGANIZATION_ID");
  const branchId = required("CLOUD_BOOTSTRAP_BRANCH_ID");
  const globalUserId = required("CLOUD_BOOTSTRAP_ADMIN_GLOBAL_USER_ID");
  const organizationName = required("CLOUD_BOOTSTRAP_ORGANIZATION_NAME");
  const branchCode = required("CLOUD_BOOTSTRAP_BRANCH_CODE");
  const branchName = required("CLOUD_BOOTSTRAP_BRANCH_NAME");
  const timezone = required("BUSINESS_TIMEZONE");
  const adminEmail = required("CLOUD_BOOTSTRAP_ADMIN_EMAIL").toLowerCase();

  if (![organizationId, branchId, globalUserId].every((id) => uuidPattern.test(id))) {
    throw new Error("Organization, branch, and global user IDs must be explicit UUIDs.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error("CLOUD_BOOTSTRAP_ADMIN_EMAIL is invalid.");
  }
  if (!Intl.DateTimeFormat(undefined, { timeZone: timezone })) {
    throw new Error("BUSINESS_TIMEZONE is invalid.");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const migrations = await client.query<{ version: string }>(
      `SELECT version FROM cloud_schema_migrations WHERE version IN ('001', '002')`
    );
    if (migrations.rowCount !== 2) {
      throw new Error("Cloud authentication migrations 001 and 002 must be applied first.");
    }
    const admin = await client.query<{
      id: string;
      auth_epoch: number;
      global_user_id: string | null;
      organization_id: string | null;
    }>(
      `SELECT id, auth_epoch, global_user_id, organization_id
       FROM app_users
       WHERE lower(email) = $1 AND role = 'admin' AND is_active = TRUE
       FOR UPDATE`,
      [adminEmail]
    );
    if (
      !admin.rows[0] ||
      admin.rows[0].global_user_id ||
      admin.rows[0].organization_id
    ) {
      throw new Error("The active legacy administrator is missing or already mapped.");
    }
    await client.query(
      `INSERT INTO organizations (id, name) VALUES ($1, $2)`,
      [organizationId, organizationName]
    );
    await client.query(
      `INSERT INTO branches (id, organization_id, code, name, business_timezone)
       VALUES ($1, $2, $3, $4, $5)`,
      [branchId, organizationId, branchCode, branchName, timezone]
    );
    const updated = await client.query(
      `UPDATE app_users
       SET global_user_id = $1, organization_id = $2,
           cloud_revision = cloud_revision + 1
       WHERE id = $3 AND global_user_id IS NULL AND organization_id IS NULL`,
      [globalUserId, organizationId, admin.rows[0].id]
    );
    if (updated.rowCount !== 1) {
      throw new Error("The legacy administrator mapping changed during bootstrap.");
    }
    await client.query(
      `INSERT INTO user_branch_grants (
         organization_id, global_user_id, branch_id, role, permissions,
         revision, auth_epoch, valid_from, offline_valid_until, is_active
       ) VALUES ($1, $2, $3, 'admin', $4, 1, $5, NOW(),
                 NOW() + INTERVAL '24 hours', TRUE)`,
      [
        organizationId,
        globalUserId,
        branchId,
        JSON.stringify(adminPermissions),
        admin.rows[0].auth_epoch,
      ]
    );
    await client.query(
      `INSERT INTO user_change_log (
         organization_id, global_user_id, branch_id, revision, change_payload
       ) VALUES ($1, $2, $3, 1, '{"action":"organization_bootstrap"}')`,
      [organizationId, globalUserId, branchId]
    );
    await client.query(
      `INSERT INTO auth_audit_log (
         id, organization_id, actor_user_id, subject_global_user_id,
         action, metadata
       ) VALUES ($1, $2, $3, $4, 'organization.initialized', $5)`,
      [
        randomUUID(),
        organizationId,
        admin.rows[0].id,
        globalUserId,
        JSON.stringify({ branchId }),
      ]
    );
    await client.query("COMMIT");
    console.info("Cloud administrator and initial branch were mapped successfully.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

bootstrapOrganization()
  .catch((error: unknown) => {
    console.error(
      `[Auth bootstrap] Failed (${error instanceof Error ? error.message : "unknown error"}).`
    );
    process.exitCode = 1;
  })
  .finally(async () => pool.end());
