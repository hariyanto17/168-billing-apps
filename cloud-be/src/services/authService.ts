import bcrypt from "bcryptjs";
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  randomBytes,
  randomUUID,
} from "crypto";
import jwt, { JwtPayload } from "jsonwebtoken";
import { PoolClient, QueryResultRow } from "pg";
import { pool } from "../db/pool";

const CLOUD_ISSUER = "api-relay-cloud";
const CLOUD_AUDIENCE = "cloud-fe";
const CLOUD_AUTH_ISSUER = "api-relay-cloud-auth";
const CLOUD_SYNC_AUDIENCE = "cloud-auth-sync";
const ACTIVATION_AUDIENCE = "local-auth-activation";
const USER_PERMISSIONS = new Set([
  "relay:control",
  "table:transfer",
  "transaction:resolve",
  "users:manage",
  "devices:manage",
  "printer:manage",
  "pricing:manage",
  "reports:read",
]);
const DEFAULT_EMPLOYEE_PERMISSIONS = [
  "relay:control",
  "table:transfer",
  "transaction:resolve",
];
const DEFAULT_ADMIN_PERMISSIONS = Array.from(USER_PERMISSIONS);

export type UserRole = "admin" | "employee";

export interface CloudPrincipal {
  id: string;
  globalUserId: string | null;
  organizationId: string | null;
  name: string;
  email: string;
  role: UserRole;
  authEpoch: number;
  isActive: boolean;
}

interface UserRow extends QueryResultRow {
  id: string;
  global_user_id: string | null;
  organization_id: string | null;
  name: string;
  email: string;
  password_hash: string | null;
  role: UserRole;
  is_active: boolean;
  auth_epoch: number;
  session_epoch: number | string;
}

export class AuthError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number
  ) {
    super(message);
    this.name = "AuthError";
  }
}

const getSessionSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new AuthError("AUTH_CONFIGURATION_MISSING", "JWT_SECRET must be at least 32 bytes.", 503);
  }
  return secret;
};

export const revokeCloudSession = async (token: string | null): Promise<void> => {
  if (!token) return;
  try {
    const verified = jwt.verify(token, getSessionSecret(), {
      algorithms: ["HS256"],
      issuer: CLOUD_ISSUER,
      audience: CLOUD_AUDIENCE,
      ignoreExpiration: true,
    });
    if (
      typeof verified === "string" ||
      !verified.sub ||
      typeof verified.sessionEpoch !== "number" ||
      !Number.isSafeInteger(verified.sessionEpoch)
    ) {
      return;
    }
    await pool.query(
      `UPDATE app_users SET session_epoch = session_epoch + 1
       WHERE id = $1 AND session_epoch = $2`,
      [verified.sub, verified.sessionEpoch]
    );
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return;
    throw error;
  }
};

const getSigningPrivateKey = (): string => {
  const value = process.env.CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64;
  if (!value) {
    throw new AuthError(
      "AUTH_CONFIGURATION_MISSING",
      "Cloud authorization signing key is not configured.",
      503
    );
  }
  const pem = Buffer.from(value, "base64").toString("utf8");
  const key = createPrivateKey(pem);
  if (
    key.asymmetricKeyType !== "rsa" ||
    Number(key.asymmetricKeyDetails?.modulusLength) < 2048
  ) {
    throw new AuthError(
      "AUTH_CONFIGURATION_INVALID",
      "Cloud authorization signing key must be RSA-2048 or stronger.",
      503
    );
  }
  return pem;
};

export const validateAuthConfig = (): void => {
  getSessionSecret();
  getSigningPrivateKey();
};

export const issueCloudSession = (user: UserRow): string =>
  jwt.sign(
    {
      globalUserId: user.global_user_id,
      organizationId: user.organization_id,
      role: user.role,
      authEpoch: Number(user.auth_epoch),
      sessionEpoch: Number(user.session_epoch),
    },
    getSessionSecret(),
    {
      algorithm: "HS256",
      subject: String(user.id),
      issuer: CLOUD_ISSUER,
      audience: CLOUD_AUDIENCE,
      expiresIn: "12h",
    }
  );

export const authenticateUser = async (email: string, password: string) => {
  const result = await pool.query<UserRow>(
    `SELECT id, global_user_id, organization_id, name, email,
          password_hash, role, is_active, auth_epoch, session_epoch
     FROM app_users
     WHERE lower(email) = lower($1)`,
    [email.trim()]
  );
  const user = result.rows[0];
  if (
    !user ||
    !user.is_active ||
    user.role !== "admin" ||
    !user.password_hash ||
    !(await bcrypt.compare(password, user.password_hash))
  ) {
    return null;
  }
  return {
    token: issueCloudSession(user),
    user: {
      id: String(user.id),
      globalUserId: user.global_user_id,
      organizationId: user.organization_id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.is_active,
    },
  };
};

const digest = (value: string): Buffer =>
  createHash("sha256").update(value, "utf8").digest();

const requireOrganization = (principal: CloudPrincipal): string => {
  if (principal.role !== "admin" || !principal.organizationId) {
    throw new AuthError(
      "ORGANIZATION_NOT_MAPPED",
      "This administrator has not been explicitly assigned to an organization.",
      403
    );
  }
  return principal.organizationId;
};

const validateNameEmail = (name: unknown, email: unknown): {
  name: string;
  email: string;
} => {
  if (
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 120 ||
    typeof email !== "string" ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new AuthError("INVALID_USER", "User name or email is invalid.", 400);
  }
  return { name: name.trim(), email: email.trim().toLowerCase() };
};

const validateBranchIds = (branchIds: unknown, required = true): string[] => {
  if (
    !Array.isArray(branchIds) ||
    (required && branchIds.length === 0) ||
    branchIds.length > 100 ||
    branchIds.some((id) => typeof id !== "string")
  ) {
    throw new AuthError("INVALID_BRANCHES", "At least one valid branch is required.", 400);
  }
  return Array.from(new Set(branchIds as string[]));
};

const validateRolePermissions = (
  roleValue: unknown,
  permissionValues: unknown
): { role: UserRole; permissions: string[] } => {
  if (roleValue !== "admin" && roleValue !== "employee") {
    throw new AuthError("INVALID_ROLE", "Role is invalid.", 400);
  }
  const permissions =
    permissionValues === undefined
      ? roleValue === "admin"
        ? DEFAULT_ADMIN_PERMISSIONS
        : DEFAULT_EMPLOYEE_PERMISSIONS
      : permissionValues;
  if (
    !Array.isArray(permissions) ||
    permissions.some(
      (permission) =>
        typeof permission !== "string" || !USER_PERMISSIONS.has(permission)
    )
  ) {
    throw new AuthError("INVALID_PERMISSIONS", "One or more permissions are invalid.", 400);
  }
  if (roleValue === "admin" && !permissions.includes("users:manage")) {
    throw new AuthError("INVALID_PERMISSIONS", "Administrators require users:manage.", 400);
  }
  return { role: roleValue, permissions: Array.from(new Set(permissions)) };
};

const assertBranchOwnership = async (
  client: Pick<PoolClient, "query">,
  organizationId: string,
  branchIds: string[]
): Promise<void> => {
  const result = await client.query(
    `SELECT id FROM branches
     WHERE organization_id = $1 AND id = ANY($2::uuid[])`,
    [organizationId, branchIds]
  );
  if (result.rowCount !== branchIds.length) {
    throw new AuthError("INVALID_BRANCHES", "A branch is outside this organization.", 403);
  }
};

const addAuditLog = async (
  client: Pick<PoolClient, "query">,
  organizationId: string,
  actorId: string,
  subjectGlobalUserId: string | null,
  action: string,
  metadata: Record<string, string | boolean | number>
): Promise<void> => {
  await client.query(
    `INSERT INTO auth_audit_log (
       id, organization_id, actor_user_id, subject_global_user_id, action, metadata
     ) VALUES ($1, $2, $3, $4, $5, $6)`,
    [randomUUID(), organizationId, actorId, subjectGlobalUserId, action, JSON.stringify(metadata)]
  );
};

const issueActivationToken = async (
  client: Pick<PoolClient, "query">,
  principal: CloudPrincipal,
  organizationId: string,
  globalUserId: string,
  branchId: string
): Promise<string> => {
  const token = randomBytes(32).toString("base64url");
  const minutes = Number(process.env.ACTIVATION_TOKEN_TTL_MINUTES) || 60;
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 1440) {
    throw new AuthError("AUTH_CONFIGURATION_INVALID", "Activation token lifetime is invalid.", 503);
  }
  await client.query(
    `INSERT INTO user_activation_tokens (
       id, organization_id, global_user_id, branch_id, token_digest,
       expires_at, created_by
     ) VALUES ($1, $2, $3, $4, $5, NOW() + ($6 * INTERVAL '1 minute'), $7)`,
    [
      randomUUID(),
      organizationId,
      globalUserId,
      branchId,
      digest(token),
      minutes,
      principal.id,
    ]
  );
  return token;
};

export const listBranches = async (principal: CloudPrincipal) => {
  const organizationId = requireOrganization(principal);
  const result = await pool.query<{
    id: string;
    code: string;
    name: string;
    business_timezone: string;
  }>(
    `SELECT id, code, name, business_timezone
     FROM branches WHERE organization_id = $1 ORDER BY code`,
    [organizationId]
  );
  return result.rows.map((branch) => ({
    id: branch.id,
    code: branch.code,
    name: branch.name,
    businessTimezone: branch.business_timezone,
  }));
};

export const listDevices = async (principal: CloudPrincipal) => {
  const organizationId = requireOrganization(principal);
  const result = await pool.query(
    `SELECT d.id, d.branch_id AS "branchId", b.code AS "branchCode",
            b.name AS "branchName", d.label, d.status,
            d.created_at AS "createdAt", d.last_seen_at AS "lastSeenAt",
            n.id AS "syncNodeId"
     FROM cashier_devices d
     JOIN branches b ON b.id = d.branch_id
     LEFT JOIN sync_nodes n
       ON n.cashier_device_id = d.id AND n.branch_id = d.branch_id
     WHERE b.organization_id = $1
     ORDER BY d.created_at DESC`,
    [organizationId]
  );
  return result.rows;
};

export const revokeDevice = async (
  principal: CloudPrincipal,
  deviceId: string
): Promise<{ id: string; status: "revoked" }> => {
  const organizationId = requireOrganization(principal);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const device = await client.query<{ id: string; sync_node_id: string }>(
      `SELECT d.id, n.id AS sync_node_id
       FROM cashier_devices d
       JOIN branches b ON b.id = d.branch_id
       JOIN sync_nodes n
         ON n.cashier_device_id = d.id AND n.branch_id = d.branch_id
       WHERE d.id = $1 AND b.organization_id = $2
       FOR UPDATE OF d, n`,
      [deviceId, organizationId]
    );
    if (!device.rowCount) {
      throw new AuthError("DEVICE_NOT_FOUND", "Device was not found.", 404);
    }
    await client.query(
      "UPDATE cashier_devices SET status = 'revoked' WHERE id = $1",
      [deviceId]
    );
    await client.query(
      "UPDATE sync_nodes SET status = 'revoked' WHERE id = $1",
      [device.rows[0].sync_node_id]
    );
    await client.query(
      `INSERT INTO auth_audit_log (
         id, organization_id, actor_user_id, action, metadata
       ) VALUES ($1, $2, $3, 'device.revoked', $4)`,
      [
        randomUUID(),
        organizationId,
        principal.id,
        JSON.stringify({ deviceId }),
      ]
    );
    await client.query("COMMIT");
    return { id: deviceId, status: "revoked" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const listUsers = async (principal: CloudPrincipal) => {
  const organizationId = requireOrganization(principal);
  const result = await pool.query(
    `SELECT u.global_user_id AS id, u.name, u.email, u.role,
            u.is_active AS "isActive", u.activation_status AS "activationStatus",
            u.cloud_revision AS revision,
            COALESCE(
              jsonb_agg(
                jsonb_build_object(
                  'branchId', g.branch_id,
                  'role', g.role,
                  'permissions', g.permissions,
                  'active', g.is_active
                )
              ) FILTER (WHERE g.branch_id IS NOT NULL),
              '[]'::jsonb
            ) AS grants
     FROM app_users u
     LEFT JOIN user_branch_grants g
       ON g.global_user_id = u.global_user_id
      AND g.organization_id = u.organization_id
     WHERE u.organization_id = $1 AND u.global_user_id IS NOT NULL
     GROUP BY u.id
     ORDER BY u.name`,
    [organizationId]
  );
  return result.rows;
};

export const createUser = async (
  principal: CloudPrincipal,
  input: {
    name: unknown;
    email: unknown;
    role: unknown;
    permissions?: unknown;
    branchIds: unknown;
    activationBranchId?: unknown;
  }
) => {
  const organizationId = requireOrganization(principal);
  const { name, email } = validateNameEmail(input.name, input.email);
  const { role, permissions } = validateRolePermissions(input.role, input.permissions);
  const branchIds = validateBranchIds(input.branchIds);
  const activationBranchId =
    typeof input.activationBranchId === "string"
      ? input.activationBranchId
      : branchIds[0];
  if (!branchIds.includes(activationBranchId)) {
    throw new AuthError("INVALID_BRANCHES", "Activation branch must be assigned to the user.", 400);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await assertBranchOwnership(client, organizationId, branchIds);
    const globalUserId = randomUUID();
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO app_users (
         global_user_id, organization_id, name, email, password_hash, role,
         is_active, activation_status, cloud_revision, auth_epoch
       ) VALUES ($1, $2, $3, $4, NULL, $5, TRUE, 'pending', 1, 0)
       RETURNING id`,
      [globalUserId, organizationId, name, email, role]
    );
    for (const branchId of branchIds) {
      await client.query(
        `INSERT INTO user_branch_grants (
           organization_id, global_user_id, branch_id, role, permissions,
           revision, auth_epoch, valid_from, offline_valid_until, is_active
         ) VALUES ($1, $2, $3, $4, $5, 1, 0, NOW(), NOW() + INTERVAL '24 hours', TRUE)`,
        [organizationId, globalUserId, branchId, role, JSON.stringify(permissions)]
      );
    }
    await client.query(
      `INSERT INTO user_change_log (
         organization_id, global_user_id, branch_id, revision, change_payload
       ) VALUES ($1, $2, $3, 1, $4)`,
      [organizationId, globalUserId, null, JSON.stringify({ action: "created" })]
    );
    const activationToken = await issueActivationToken(
      client,
      principal,
      organizationId,
      globalUserId,
      activationBranchId
    );
    await addAuditLog(client, organizationId, principal.id, globalUserId, "user.created", {
      role,
      branchCount: branchIds.length,
    });
    await client.query("COMMIT");
    return {
      id: globalUserId,
      name,
      email,
      role,
      isActive: true,
      activationStatus: "pending",
      branchIds,
      activationToken,
      activationExpiresInMinutes: Number(process.env.ACTIVATION_TOKEN_TTL_MINUTES) || 60,
      legacyId: inserted.rows[0].id,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      throw new AuthError("EMAIL_ALREADY_EXISTS", "Email already exists.", 409);
    }
    throw error;
  } finally {
    client.release();
  }
};

export const updateUser = async (
  principal: CloudPrincipal,
  globalUserId: string,
  input: {
    name: unknown;
    email: unknown;
    role: unknown;
    permissions?: unknown;
    branchIds: unknown;
    isActive: unknown;
  }
) => {
  const organizationId = requireOrganization(principal);
  const { name, email } = validateNameEmail(input.name, input.email);
  const { role, permissions } = validateRolePermissions(input.role, input.permissions);
  const branchIds = validateBranchIds(input.branchIds, false);
  if (typeof input.isActive !== "boolean") {
    throw new AuthError("INVALID_USER", "isActive must be boolean.", 400);
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await assertBranchOwnership(client, organizationId, branchIds);
    const current = await client.query<{ id: string; auth_epoch: number; cloud_revision: number }>(
      `SELECT id, auth_epoch, cloud_revision FROM app_users
       WHERE organization_id = $1 AND global_user_id = $2 FOR UPDATE`,
      [organizationId, globalUserId]
    );
    if (!current.rowCount) throw new AuthError("USER_NOT_FOUND", "User was not found.", 404);
    const newEpoch = Number(current.rows[0].auth_epoch) + 1;
    const revision = Number(current.rows[0].cloud_revision) + 1;
    await client.query(
      `UPDATE app_users
       SET name = $1, email = $2, role = $3, is_active = $4,
           auth_epoch = $5, cloud_revision = $6,
           activation_status = CASE WHEN $4 THEN activation_status ELSE 'active' END
       WHERE id = $7`,
      [name, email, role, input.isActive, newEpoch, revision, current.rows[0].id]
    );
    await client.query(
      `UPDATE user_branch_grants
       SET is_active = FALSE, auth_epoch = $1, revision = $2,
           offline_valid_until = NOW(), updated_at = NOW()
       WHERE organization_id = $3 AND global_user_id = $4`,
      [newEpoch, revision, organizationId, globalUserId]
    );
    for (const branchId of branchIds) {
      await client.query(
        `INSERT INTO user_branch_grants (
           organization_id, global_user_id, branch_id, role, permissions,
           revision, auth_epoch, valid_from, offline_valid_until, is_active
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW() + INTERVAL '24 hours', $8)
         ON CONFLICT (global_user_id, branch_id) DO UPDATE
           SET role = EXCLUDED.role, permissions = EXCLUDED.permissions,
               revision = EXCLUDED.revision, auth_epoch = EXCLUDED.auth_epoch,
               valid_from = EXCLUDED.valid_from,
               offline_valid_until = EXCLUDED.offline_valid_until,
               is_active = EXCLUDED.is_active, updated_at = NOW()`,
        [
          organizationId,
          globalUserId,
          branchId,
          role,
          JSON.stringify(permissions),
          revision,
          newEpoch,
          input.isActive,
        ]
      );
    }
    await client.query(
      `INSERT INTO user_change_log (
         organization_id, global_user_id, branch_id, revision, change_payload
       ) VALUES ($1, $2, NULL, $3, $4)`,
      [
        organizationId,
        globalUserId,
        revision,
        JSON.stringify({ action: input.isActive ? "updated" : "deactivated" }),
      ]
    );
    await addAuditLog(
      client,
      organizationId,
      principal.id,
      globalUserId,
      input.isActive ? "user.updated" : "user.deactivated",
      { role, branchCount: branchIds.length }
    );
    await client.query("COMMIT");
    return { id: globalUserId, name, email, role, isActive: input.isActive, branchIds, permissions };
  } catch (error) {
    await client.query("ROLLBACK");
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      throw new AuthError("EMAIL_ALREADY_EXISTS", "Email already exists.", 409);
    }
    throw error;
  } finally {
    client.release();
  }
};

export const resetUserPassword = async (
  principal: CloudPrincipal,
  globalUserId: string,
  branchId: string
) => {
  const organizationId = requireOrganization(principal);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const user = await client.query<{ id: string; auth_epoch: number; cloud_revision: number }>(
      `SELECT id, auth_epoch, cloud_revision FROM app_users
       WHERE organization_id = $1 AND global_user_id = $2 FOR UPDATE`,
      [organizationId, globalUserId]
    );
    if (!user.rowCount) throw new AuthError("USER_NOT_FOUND", "User was not found.", 404);
    const grant = await client.query(
      `SELECT 1 FROM user_branch_grants
       WHERE organization_id = $1 AND global_user_id = $2 AND branch_id = $3
         AND is_active = TRUE`,
      [organizationId, globalUserId, branchId]
    );
    if (!grant.rowCount) throw new AuthError("INVALID_BRANCHES", "User has no access to this branch.", 403);
    const newEpoch = Number(user.rows[0].auth_epoch) + 1;
    const revision = Number(user.rows[0].cloud_revision) + 1;
    await client.query(
      `UPDATE app_users SET auth_epoch = $1, cloud_revision = $2,
       activation_status = 'pending' WHERE id = $3`,
      [newEpoch, revision, user.rows[0].id]
    );
    await client.query(
      `UPDATE user_branch_grants SET auth_epoch = $1, revision = $2,
       updated_at = NOW() WHERE organization_id = $3 AND global_user_id = $4`,
      [newEpoch, revision, organizationId, globalUserId]
    );
    await client.query(
      `UPDATE user_activation_tokens SET consumed_at = COALESCE(consumed_at, NOW())
       WHERE organization_id = $1 AND global_user_id = $2 AND consumed_at IS NULL`,
      [organizationId, globalUserId]
    );
    const token = await issueActivationToken(
      client,
      principal,
      organizationId,
      globalUserId,
      branchId
    );
    await addAuditLog(client, organizationId, principal.id, globalUserId, "user.password_reset_issued", {});
    await client.query("COMMIT");
    return {
      activationToken: token,
      activationExpiresInMinutes: Number(process.env.ACTIVATION_TOKEN_TTL_MINUTES) || 60,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const claimActivation = async (activationToken: string, requestId: string) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const row = await client.query<{
      id: string;
      organization_id: string;
      global_user_id: string;
      branch_id: string;
      request_id: string | null;
      consumed_at: Date | null;
      expires_at: Date;
      name: string;
      email: string;
      role: UserRole;
      is_active: boolean;
      activation_status: string;
      auth_epoch: number;
      cloud_revision: number;
      permissions: string[];
      grant_active: boolean;
    }>(
      `SELECT t.id, t.organization_id, t.global_user_id, t.branch_id,
              t.request_id, t.consumed_at, t.expires_at,
              u.name, u.email, u.role, u.is_active, u.activation_status,
              u.auth_epoch, u.cloud_revision, g.permissions,
              g.is_active AS grant_active
       FROM user_activation_tokens t
       JOIN app_users u
         ON u.organization_id = t.organization_id
        AND u.global_user_id = t.global_user_id
       JOIN user_branch_grants g
         ON g.organization_id = t.organization_id
        AND g.global_user_id = t.global_user_id
        AND g.branch_id = t.branch_id
       WHERE t.token_digest = $1
       FOR UPDATE OF t, u, g`,
      [digest(activationToken)]
    );
    const token = row.rows[0];
    if (!token) throw new AuthError("ACTIVATION_INVALID", "Activation credential is invalid.", 401);
    if (token.consumed_at && token.request_id !== requestId) {
      throw new AuthError("ACTIVATION_ALREADY_USED", "Activation credential has already been used.", 409);
    }
    if (new Date(token.expires_at) <= new Date() && !token.consumed_at) {
      throw new AuthError("ACTIVATION_EXPIRED", "Activation credential has expired.", 410);
    }
    if (!token.is_active || !token.grant_active) {
      throw new AuthError("USER_REVOKED", "This user is not authorized for activation.", 403);
    }
    if (!token.consumed_at) {
      await client.query(
        `UPDATE user_activation_tokens
         SET consumed_at = NOW(), request_id = $1 WHERE id = $2`,
        [requestId, token.id]
      );
      await client.query(
        `UPDATE app_users SET activation_status = 'active' WHERE global_user_id = $1`,
        [token.global_user_id]
      );
    }
    const now = new Date();
    const offlineValidUntil = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const grantToken = jwt.sign(
      {
        activationId: token.id,
        requestId,
        globalUserId: token.global_user_id,
        organizationId: token.organization_id,
        branchId: token.branch_id,
        name: token.name,
        email: token.email,
        role: token.role,
        permissions: token.permissions,
        authEpoch: Number(token.auth_epoch),
        revision: Number(token.cloud_revision),
        active: true,
        cloudAuthorizedAt: now.toISOString(),
        offlineValidUntil: offlineValidUntil.toISOString(),
      },
      getSigningPrivateKey(),
      {
        algorithm: "RS256",
        issuer: CLOUD_AUTH_ISSUER,
        audience: ACTIVATION_AUDIENCE,
        expiresIn: "5m",
      }
    );
    await client.query("COMMIT");
    return { grantToken };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const issueDeviceEnrollment = async (
  principal: CloudPrincipal,
  branchId: string
) => {
  const organizationId = requireOrganization(principal);
  const token = randomBytes(32).toString("base64url");
  const result = await pool.query(
    `INSERT INTO device_enrollments (id, branch_id, code_digest, expires_at)
     SELECT $1, b.id, $2, NOW() + INTERVAL '30 minutes'
     FROM branches b
     WHERE b.id = $3 AND b.organization_id = $4
     RETURNING id`,
    [randomUUID(), digest(token), branchId, organizationId]
  );
  if (!result.rowCount) throw new AuthError("INVALID_BRANCHES", "Branch was not found.", 404);
  await pool.query(
    `INSERT INTO auth_audit_log (
       id, organization_id, actor_user_id, action, metadata
     ) VALUES ($1, $2, $3, 'device.enrollment_issued', $4)`,
    [randomUUID(), organizationId, principal.id, JSON.stringify({ branchId })]
  );
  return { enrollmentCode: token, expiresInMinutes: 30 };
};

const validateDevicePublicKey = (pem: string): string => {
  if (typeof pem !== "string" || pem.length > 4096) {
    throw new AuthError("INVALID_DEVICE_KEY", "Device public key is invalid.", 400);
  }
  try {
    const key = createPublicKey(pem);
    if (
      key.asymmetricKeyType !== "rsa" ||
      Number(key.asymmetricKeyDetails?.modulusLength) < 2048
    ) {
      throw new Error("RSA-2048 or stronger is required.");
    }
    return key.export({ type: "spki", format: "pem" }).toString();
  } catch {
    throw new AuthError("INVALID_DEVICE_KEY", "Device public key is invalid.", 400);
  }
};

export const claimDeviceEnrollment = async (
  enrollmentCode: string,
  label: string,
  requestId: string,
  publicKeyInput: string
) => {
  if (label.trim().length < 2 || label.trim().length > 120) {
    throw new AuthError("INVALID_DEVICE", "Device label is invalid.", 400);
  }
  const publicKey = validateDevicePublicKey(publicKeyInput);
  const keyFingerprint = digest(publicKey);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const enrollment = await client.query<{
      id: string;
      branch_id: string;
      expires_at: Date;
      consumed_at: Date | null;
      enrollment_request_id: string | null;
      cashier_device_id: string | null;
      sync_node_id: string | null;
      public_key_sha256: Buffer | null;
      organization_id: string;
      organization_name: string;
      branch_code: string;
      branch_name: string;
      business_timezone: string;
    }>(
      `SELECT e.id, e.branch_id, e.expires_at, e.consumed_at,
              e.enrollment_request_id, e.cashier_device_id, e.sync_node_id,
              e.public_key_sha256, b.organization_id, o.name AS organization_name,
              b.code AS branch_code, b.name AS branch_name,
              b.business_timezone
       FROM device_enrollments e
       JOIN branches b ON b.id = e.branch_id
       JOIN organizations o ON o.id = b.organization_id
       WHERE e.code_digest = $1
       FOR UPDATE OF e`,
      [digest(enrollmentCode)]
    );
    const row = enrollment.rows[0];
    if (!row) throw new AuthError("ENROLLMENT_INVALID", "Device enrollment code is invalid.", 401);
    if (row.consumed_at) {
      if (
        row.enrollment_request_id !== requestId ||
        !row.public_key_sha256?.equals(keyFingerprint) ||
        !row.cashier_device_id ||
        !row.sync_node_id
      ) {
        throw new AuthError("ENROLLMENT_ALREADY_USED", "Device enrollment code has already been used.", 409);
      }
      await client.query("COMMIT");
      return {
        organizationId: row.organization_id,
        organizationName: row.organization_name,
        branchId: row.branch_id,
        branchCode: row.branch_code,
        branchName: row.branch_name,
        businessTimezone: row.business_timezone,
        deviceId: row.cashier_device_id,
        syncNodeId: row.sync_node_id,
      };
    }
    if (new Date(row.expires_at) <= new Date()) {
      throw new AuthError("ENROLLMENT_EXPIRED", "Device enrollment code has expired.", 410);
    }
    const deviceId = randomUUID();
    const syncNodeId = randomUUID();
    await client.query(
      `INSERT INTO cashier_devices (id, branch_id, label, status)
       VALUES ($1, $2, $3, 'active')`,
      [deviceId, row.branch_id, label.trim()]
    );
    await client.query(
      `INSERT INTO sync_nodes (id, branch_id, status, cashier_device_id)
       VALUES ($1, $2, 'active', $3)`,
      [syncNodeId, row.branch_id, deviceId]
    );
    await client.query(
      `INSERT INTO sync_node_keys (id, sync_node_id, public_key_pem, status)
       VALUES ($1, $2, $3, 'active')`,
      [randomUUID(), syncNodeId, publicKey]
    );
    await client.query(
      `UPDATE device_enrollments
       SET consumed_at = NOW(), enrollment_request_id = $1,
           cashier_device_id = $2, sync_node_id = $3, public_key_sha256 = $4
       WHERE id = $5`,
      [requestId, deviceId, syncNodeId, keyFingerprint, row.id]
    );
    await client.query(
      `INSERT INTO auth_audit_log (
         id, organization_id, action, metadata
       ) VALUES ($1, $2, 'device.enrolled', $3)`,
      [randomUUID(), row.organization_id, JSON.stringify({ branchId: row.branch_id, deviceId })]
    );
    await client.query("COMMIT");
    return {
      organizationId: row.organization_id,
      organizationName: row.organization_name,
      branchId: row.branch_id,
      branchCode: row.branch_code,
      branchName: row.branch_name,
      businessTimezone: row.business_timezone,
      deviceId,
      syncNodeId,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const authenticateSyncNode = async (token: string) => {
  let claims: JwtPayload;
  let deviceActive = false;
  try {
    const unverified = jwt.decode(token);
    if (!unverified || typeof unverified === "string" || !unverified.sub) {
      throw new Error("Missing sync-node identity.");
    }
    const result = await pool.query<{
      public_key_pem: string;
      node_status: string;
      device_status: string;
    }>(
      `SELECT k.public_key_pem, n.status AS node_status,
              d.status AS device_status
       FROM sync_nodes n
       JOIN sync_node_keys k ON k.sync_node_id = n.id
       JOIN cashier_devices d
         ON d.branch_id = n.branch_id AND d.id = n.cashier_device_id
       WHERE n.id = $1 AND k.status = 'active'`,
      [unverified.sub]
    );
    const key = result.rows[0];
    if (!key) throw new Error("Unknown sync node.");
    const verified = jwt.verify(token, key.public_key_pem, {
      algorithms: ["RS256"],
      issuer: `sync-node:${unverified.sub}`,
      audience: CLOUD_SYNC_AUDIENCE,
      clockTolerance: 30,
      maxAge: "2m",
    });
    if (!verified || typeof verified === "string") throw new Error("Invalid assertion.");
    claims = verified;
    deviceActive = key.node_status === "active" && key.device_status === "active";
    await pool.query(
      `UPDATE cashier_devices
       SET last_seen_at = NOW()
       WHERE id = (
         SELECT cashier_device_id FROM sync_nodes WHERE id = $1
       ) AND status = 'active'`,
      [String(claims.sub)]
    );
    return { syncNodeId: String(claims.sub), deviceActive };
  } catch {
    throw new AuthError("SYNC_NODE_UNAUTHORIZED", "Authorized Local device credentials are required.", 401);
  }
};

export const createAuthorizationSnapshot = async (syncNodeId: string) => {
  const node = await pool.query<{
    branch_id: string;
    organization_id: string;
    node_status: string;
    device_status: string;
  }>(
    `SELECT n.branch_id, b.organization_id, n.status AS node_status,
            d.status AS device_status
     FROM sync_nodes n
     JOIN branches b ON b.id = n.branch_id
     JOIN cashier_devices d
       ON d.branch_id = n.branch_id AND d.id = n.cashier_device_id
     WHERE n.id = $1`,
    [syncNodeId]
  );
  const identity = node.rows[0];
  if (!identity) throw new AuthError("SYNC_NODE_UNAUTHORIZED", "Local device is revoked.", 401);
  const deviceActive =
    identity.node_status === "active" && identity.device_status === "active";
  const now = new Date();
  const grants = deviceActive ? await pool.query<{
    global_user_id: string;
    name: string;
    email: string;
    role: UserRole;
    is_active: boolean;
    activation_status: string;
    auth_epoch: number;
    revision: number;
    permissions: string[];
    grant_active: boolean;
  }  >(
    `SELECT u.global_user_id, u.name, u.email, g.role,
            u.is_active, u.activation_status, u.auth_epoch, g.revision, g.permissions,
            g.is_active AS grant_active
     FROM user_branch_grants g
     JOIN app_users u
       ON u.organization_id = g.organization_id
      AND u.global_user_id = g.global_user_id
     WHERE g.branch_id = $1 AND g.organization_id = $2
     ORDER BY u.global_user_id`,
    [identity.branch_id, identity.organization_id]
  ) : { rows: [] };
  const cursor = await pool.query<{ policy_version: string }>(
    `SELECT COALESCE(MAX(cursor), 0)::text AS policy_version
     FROM user_change_log WHERE organization_id = $1`,
    [identity.organization_id]
  );
  const payload = {
    syncNodeId,
    organizationId: identity.organization_id,
    branchId: identity.branch_id,
    deviceActive,
    cloudAuthorizedAt: now.toISOString(),
    policyVersion: Number(cursor.rows[0].policy_version),
    users: grants.rows.map((grant) => ({
      globalUserId: grant.global_user_id,
      name: grant.name,
      email: grant.email,
      role: grant.role,
      active: grant.is_active && grant.grant_active,
      activated: grant.activation_status === "active",
      authEpoch: Number(grant.auth_epoch),
      revision: Number(grant.revision),
      permissions: grant.permissions,
      validFrom: now.toISOString(),
      offlineValidUntil: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    })),
  };
  const signedSnapshot = jwt.sign(payload, getSigningPrivateKey(), {
    algorithm: "RS256",
    issuer: CLOUD_AUTH_ISSUER,
    audience: `local-auth:${syncNodeId}`,
    expiresIn: "5m",
  });
  return { signedSnapshot };
};
