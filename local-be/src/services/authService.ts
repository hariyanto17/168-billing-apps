import argon2 from "argon2";
import {
  createCipheriv,
  createDecipheriv,
  createPublicKey,
  randomBytes,
  randomUUID,
  generateKeyPairSync,
} from "crypto";
import jwt, { JwtPayload } from "jsonwebtoken";
import { PoolClient, QueryResultRow } from "pg";
import { pool } from "../db/pool";

const LOCAL_ISSUER = "api-relay-local";
const LOCAL_AUDIENCE = "local-fe";
const CLOUD_AUTH_ISSUER = "api-relay-cloud-auth";
const CLOUD_ACTIVATION_AUDIENCE = "local-auth-activation";
const CLOUD_SYNC_AUDIENCE = "cloud-auth-sync";
const OFFLINE_LEASE_MS = 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;
const LOCAL_PASSWORD_SENTINEL = "!local-argon2-verifier-only!";

export type UserRole = "admin" | "employee";

export interface AuthUser {
  id: string;
  globalUserId: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  organizationId: string;
  branchId: string;
  deviceId: string;
  permissions: string[];
  branch: {
    id: string;
    code: string;
    name: string;
    businessTimezone: string;
  };
}

export interface LocalPrincipal {
  userId: string;
  globalUserId: string;
  name: string;
  email: string;
  role: UserRole;
  organizationId: string;
  branchId: string;
  deviceId: string;
  permissions: string[];
  authEpoch: number;
  sessionEpoch: number;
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
interface InstallationRow extends QueryResultRow {
  organization_id: string | null;
  branch_id: string | null;
  device_id: string | null;
  sync_node_id: string | null;
  enrollment_status: string;
  device_status: string | null;
  sync_node_status: string | null;
  device_private_key_ciphertext: Buffer | null;
}

interface ActivationClaims extends JwtPayload {
  activationId: string;
  requestId: string;
  globalUserId: string;
  organizationId: string;
  branchId: string;
  name: string;
  email: string;
  role: UserRole;
  permissions: string[];
  authEpoch: number;
  revision: number;
  active: boolean;
  cloudAuthorizedAt: string;
  offlineValidUntil: string;
}

interface AuthorizationSnapshot {
  syncNodeId: string;
  organizationId: string;
  branchId: string;
  deviceActive: boolean;
  cloudAuthorizedAt: string;
  policyVersion: number;
  users: Array<{
    globalUserId: string;
    name: string;
    email: string;
    role: UserRole;
    active: boolean;
    activated: boolean;
    authEpoch: number;
    revision: number;
    permissions: string[];
    validFrom: string;
    offlineValidUntil: string;
  }>;
}

const readBase64Setting = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new AuthError("AUTH_CONFIGURATION_MISSING", `${name} is required.`, 503);
  }
  return Buffer.from(value, "base64").toString("utf8");
};

const getLocalJwtSecret = (): string => {
  const secret = process.env.LOCAL_JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new AuthError(
      "AUTH_CONFIGURATION_MISSING",
      "LOCAL_JWT_SECRET must contain at least 32 bytes.",
      503
    );
  }
  return secret;
};

const validateCloudApiUrl = (): void => {
  const configured = process.env.CLOUD_API_URL?.trim();
  if (!configured) {
    throw new AuthError(
      "AUTH_CONFIGURATION_MISSING",
      "CLOUD_API_URL is required for authorization sync.",
      503
    );
  }
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new AuthError(
      "AUTH_CONFIGURATION_INVALID",
      "CLOUD_API_URL must be an absolute HTTP(S) URL.",
      503
    );
  }
  const localHost = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && localHost)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new AuthError(
      "AUTH_CONFIGURATION_INVALID",
      "CLOUD_API_URL must use HTTPS except for a local development host and cannot contain credentials, query, or fragment.",
      503
    );
  }
};

export const validateAuthConfig = (): void => {
  getLocalJwtSecret();
  validateCloudApiUrl();
  const publicKey = createPublicKey(
    readBase64Setting("CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64")
  );
  if (
    publicKey.asymmetricKeyType !== "rsa" ||
    Number(publicKey.asymmetricKeyDetails?.modulusLength) < 2048
  ) {
    throw new AuthError(
      "AUTH_CONFIGURATION_INVALID",
      "Cloud authorization verification key must be RSA-2048 or stronger.",
      503
    );
  }
  const deviceKey = Buffer.from(
    process.env.LOCAL_DEVICE_ENCRYPTION_KEY || "",
    "base64"
  );
  if (deviceKey.length !== 32) {
    throw new AuthError(
      "AUTH_CONFIGURATION_INVALID",
      "LOCAL_DEVICE_ENCRYPTION_KEY must be a base64-encoded 32-byte key.",
      503
    );
  }
  argon2Options();
};

const argon2Options = () => {
  const memoryCost = Number(process.env.ARGON2_MEMORY_KIB) || 19456;
  const timeCost = Number(process.env.ARGON2_TIME_COST) || 2;
  const parallelism = Number(process.env.ARGON2_PARALLELISM) || 1;
  if (
    memoryCost < 19456 ||
    memoryCost > 1_048_576 ||
    timeCost < 2 ||
    timeCost > 10 ||
    parallelism < 1 ||
    parallelism > 16
  ) {
    throw new AuthError(
      "AUTH_CONFIGURATION_INVALID",
      "Argon2id parameters are outside the supported secure range.",
      503
    );
  }
  return {
    type: argon2.argon2id,
    memoryCost,
    timeCost,
    parallelism,
    hashLength: 32,
  };
};

export const hashPassword = async (password: string): Promise<string> =>
  argon2.hash(password, { ...argon2Options(), salt: randomBytes(16) });

export const verifyPassword = async (
  password: string,
  verifier: string
): Promise<boolean> => {
  if (!verifier.startsWith("$argon2id$")) return false;
  try {
    return await argon2.verify(verifier, password);
  } catch {
    return false;
  }
};

const cloudApi = (): string => {
  const configured = process.env.CLOUD_API_URL?.trim();
  if (!configured) {
    throw new AuthError("CLOUD_UNAVAILABLE", "Cloud authorization is not configured.", 503);
  }
  const url = new URL(configured);
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new AuthError("CLOUD_UNAVAILABLE", "Cloud API must use HTTPS.", 503);
  }
  return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
};

const cloudRequest = async <T>(
  path: string,
  body: unknown
): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(`${cloudApi()}/api${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new AuthError("CLOUD_UNAVAILABLE", "Cloud authorization is unavailable.", 503);
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !payload || typeof payload !== "object") {
    throw new AuthError("CLOUD_REJECTED", "Cloud rejected the authorization request.", 401);
  }
  const envelope = payload as { status?: string; data?: T };
  if (envelope.status !== "success" || envelope.data === undefined) {
    throw new AuthError("CLOUD_REJECTED", "Cloud rejected the authorization request.", 401);
  }
  return envelope.data;
};

const getInstallation = async (
  client: Pick<PoolClient, "query">
): Promise<InstallationRow> => {
  const result = await client.query<InstallationRow>(`
    SELECT i.organization_id, i.branch_id, i.device_id, i.sync_node_id,
           i.enrollment_status, i.device_private_key_ciphertext,
           d.status AS device_status, n.status AS sync_node_status
    FROM local_installation i
    LEFT JOIN cashier_devices d
      ON d.id = i.device_id AND d.branch_id = i.branch_id
    LEFT JOIN sync_nodes n
      ON n.id = i.sync_node_id AND n.branch_id = i.branch_id
    WHERE i.id = 1
  `);
  const installation = result.rows[0];
  if (
    !installation ||
    installation.enrollment_status !== "active" ||
    !installation.organization_id ||
    !installation.branch_id ||
    !installation.device_id ||
    !installation.sync_node_id ||
    installation.device_status !== "active" ||
    installation.sync_node_status !== "active"
  ) {
    throw new AuthError(
      "DEVICE_NOT_ENROLLED",
      "This Local backend has not been enrolled for a branch.",
      403
    );
  }
  return installation;
};

const recordServerClock = async (client: Pick<PoolClient, "query">): Promise<boolean> => {
  const now = new Date();
  const result = await client.query<{ clock_rollback_detected: boolean }>(
    `UPDATE local_authorization_state
     SET clock_rollback_detected =
           clock_rollback_detected OR
           (last_server_time_at IS NOT NULL
             AND $1::timestamptz < last_server_time_at - INTERVAL '5 minutes'),
         last_server_time_at = GREATEST(COALESCE(last_server_time_at, $1), $1),
         updated_at = NOW()
     WHERE id = 1
     RETURNING clock_rollback_detected`,
    [now]
  );
  return result.rows[0]?.clock_rollback_detected ?? true;
};

const sessionCookieMaxAge = 30 * 24 * 60 * 60 * 1000;

const issueSession = (
  user: AuthUser,
  authEpoch: number,
  sessionEpoch: number
): string =>
  jwt.sign(
    {
      globalUserId: user.globalUserId,
      organizationId: user.organizationId,
      branchId: user.branchId,
      deviceId: user.deviceId,
      role: user.role,
      name: user.name,
      email: user.email,
      permissions: user.permissions,
      authEpoch,
      sessionEpoch,
    },
    getLocalJwtSecret(),
    {
      algorithm: "HS256",
      subject: user.id,
      issuer: LOCAL_ISSUER,
      audience: LOCAL_AUDIENCE,
      expiresIn: "30d",
    }
  );

export const authenticateUser = async (email: string, password: string) => {
  const now = new Date();
  const client = await pool.connect();
  try {
    const clockRollbackDetected = await recordServerClock(client);
    if (clockRollbackDetected) {
      throw new AuthError(
        "CLOCK_ROLLBACK_DETECTED",
        "Local clock changed unexpectedly; authorization sync is required.",
        403
      );
    }

    const stateResult = await client.query<{
      offline_lease_expires_at: Date | null;
      clock_rollback_detected: boolean;
    }>(
      `SELECT offline_lease_expires_at, clock_rollback_detected
       FROM local_authorization_state WHERE id = 1`
    );
    const authState = stateResult.rows[0];
    if (
      !authState ||
      authState.clock_rollback_detected ||
      !authState.offline_lease_expires_at ||
      now >= new Date(authState.offline_lease_expires_at)
    ) {
      throw new AuthError(
        "OFFLINE_LEASE_EXPIRED",
        "Local authorization has expired. Connect to Cloud before signing in.",
        403
      );
    }

    const installation = await getInstallation(client);
    const result = await client.query<
      QueryResultRow & {
        id: string;
        global_user_id: string;
        name: string;
        email: string;
        password_verifier: string;
        role: UserRole;
        permissions: string[];
        auth_epoch: number;
        session_epoch: number | string;
        revision: number;
        branch_name: string;
        branch_code: string;
        business_timezone: string;
      }
    >(
      `SELECT u.id, u.global_user_id, u.name, u.email,
              c.password_verifier, g.role, g.permissions,
              g.auth_epoch, u.session_epoch, g.revision, b.name AS branch_name,
              b.code AS branch_code, b.business_timezone
       FROM app_users u
       JOIN local_user_credentials c ON c.app_user_id = u.id
       JOIN user_branch_grants g
         ON g.global_user_id = u.global_user_id
        AND g.organization_id = u.organization_id
        AND g.branch_id = $2
       JOIN branches b ON b.id = g.branch_id
       WHERE lower(u.email) = lower($1)
         AND u.organization_id = $3
         AND u.is_active = TRUE
         AND g.is_active = TRUE
         AND g.offline_valid_until > $4`,
      [email.trim(), installation.branch_id, installation.organization_id, now]
    );
    const row = result.rows[0];
    if (!row || !(await verifyPassword(password, row.password_verifier))) {
      throw new AuthError("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
    }

    const user: AuthUser = {
      id: String(row.id),
      globalUserId: row.global_user_id,
      name: row.name,
      email: row.email,
      role: row.role,
      isActive: true,
      organizationId: installation.organization_id!,
      branchId: installation.branch_id!,
      deviceId: installation.device_id!,
      permissions: Array.isArray(row.permissions) ? row.permissions : [],
      branch: {
        id: installation.branch_id!,
        code: row.branch_code,
        name: row.branch_name,
        businessTimezone: row.business_timezone,
      },
    };
    const token = issueSession(
      user,
      Number(row.auth_epoch),
      Number(row.session_epoch)
    );
    return { user, token, sessionMaxAge: sessionCookieMaxAge };
  } finally {
    client.release();
  }
};

export const getAuthenticatedUser = async (principal: LocalPrincipal) => {
  const result = await pool.query<{
    id: string;
    global_user_id: string;
    name: string;
    email: string;
    role: UserRole;
    is_active: boolean;
    organization_id: string;
    branch_name: string;
    branch_code: string;
    business_timezone: string;
  }>(
    `SELECT u.id, u.global_user_id, u.name, u.email, u.role,
            u.is_active, u.organization_id, b.name AS branch_name,
            b.code AS branch_code, b.business_timezone
     FROM app_users u
     JOIN branches b ON b.id = $3 AND b.organization_id = u.organization_id
     WHERE u.id = $1 AND u.global_user_id = $2`,
    [principal.userId, principal.globalUserId, principal.branchId]
  );
  const user = result.rows[0];
  if (!user || user.organization_id !== principal.organizationId) {
    throw new AuthError("UNAUTHORIZED", "Local user is no longer available.", 401);
  }
  return {
    id: String(user.id),
    globalUserId: user.global_user_id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.is_active,
    organizationId: user.organization_id,
    branchId: principal.branchId,
    deviceId: principal.deviceId,
    branch: {
      id: principal.branchId,
      name: user.branch_name,
      code: user.branch_code,
      businessTimezone: user.business_timezone,
    },
  };
};

const verifyCloudToken = (token: string, audience: string): JwtPayload & Record<string, unknown> => {
  try {
    const verified = jwt.verify(
      token,
      readBase64Setting("CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64"),
      {
        algorithms: ["RS256"],
        issuer: CLOUD_AUTH_ISSUER,
        audience,
        clockTolerance: 30,
      }
    );
    if (!verified || typeof verified === "string") {
      throw new Error("Invalid Cloud token payload.");
    }
    return verified as JwtPayload & Record<string, unknown>;
  } catch {
    throw new AuthError("CLOUD_ASSERTION_INVALID", "Cloud authorization assertion is invalid.", 401);
  }
};

const encryptDeviceKey = (privateKey: string): Buffer => {
  const key = Buffer.from(process.env.LOCAL_DEVICE_ENCRYPTION_KEY || "", "base64");
  if (key.length !== 32) {
    throw new AuthError(
      "AUTH_CONFIGURATION_MISSING",
      "LOCAL_DEVICE_ENCRYPTION_KEY must be a base64-encoded 32-byte key.",
      503
    );
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(privateKey, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
};

const decryptDeviceKey = (ciphertext: Buffer): string => {
  const key = Buffer.from(process.env.LOCAL_DEVICE_ENCRYPTION_KEY || "", "base64");
  if (key.length !== 32 || ciphertext.length < 29) {
    throw new AuthError("AUTH_CONFIGURATION_MISSING", "Device key encryption is unavailable.", 503);
  }
  const decipher = createDecipheriv("aes-256-gcm", key, ciphertext.subarray(0, 12));
  decipher.setAuthTag(ciphertext.subarray(12, 28));
  return Buffer.concat([
    decipher.update(ciphertext.subarray(28)),
    decipher.final(),
  ]).toString("utf8");
};

export const enrollDevice = async (code: string, label: string, requestId: string) => {
  const preparation = await prepareDeviceKey(requestId);
  if (preparation.enrolled) return preparation.enrolled;
  const result = await cloudRequest<{
    organizationId: string;
    organizationName: string;
    branchId: string;
    branchCode: string;
    branchName: string;
    businessTimezone: string;
    deviceId: string;
    syncNodeId: string;
  }>("/auth/devices/claim", {
    enrollmentCode: code,
    label,
    requestId,
    publicKey: preparation.publicKey,
  });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query<{
      enrollment_status: string;
      pending_enrollment_request_id: string | null;
    }>(
      `SELECT enrollment_status, pending_enrollment_request_id
       FROM local_installation WHERE id = 1 FOR UPDATE`
    );
    if (
      !current.rows[0] ||
      current.rows[0].enrollment_status !== "unregistered" ||
      current.rows[0].pending_enrollment_request_id !== requestId
    ) {
      throw new AuthError("DEVICE_ALREADY_ENROLLED", "This Local backend is already enrolled.", 409);
    }
    await client.query(
      `INSERT INTO organizations (id, name)
       VALUES ($1, $2)
       ON CONFLICT (id) DO NOTHING`,
      [result.organizationId, result.organizationName]
    );
    await client.query(
      `INSERT INTO branches (id, organization_id, code, name, business_timezone)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING`,
      [
        result.branchId,
        result.organizationId,
        result.branchCode,
        result.branchName,
        result.businessTimezone,
      ]
    );
    await client.query(
      `INSERT INTO cashier_devices (id, branch_id, label, status)
       VALUES ($1, $2, $3, 'active')
       ON CONFLICT (id) DO NOTHING`,
      [result.deviceId, result.branchId, label.trim()]
    );
    await client.query(
      `INSERT INTO sync_nodes (id, branch_id, status, cashier_device_id)
       VALUES ($1, $2, 'active', $3)
       ON CONFLICT (id) DO NOTHING`,
      [result.syncNodeId, result.branchId, result.deviceId]
    );
    await client.query(
      `UPDATE local_installation
       SET organization_id = $1, branch_id = $2, device_id = $3,
           sync_node_id = $4, device_private_key_ciphertext = $5,
           enrollment_request_id = $6,
           pending_enrollment_request_id = NULL,
           pending_device_private_key_ciphertext = NULL,
           pending_device_public_key = NULL,
           enrollment_status = 'active', enrolled_at = NOW()
       WHERE id = 1`,
      [
        result.organizationId,
        result.branchId,
        result.deviceId,
        result.syncNodeId,
        preparation.encryptedPrivateKey,
        requestId,
      ]
    );
    await client.query("COMMIT");
    return {
      organizationId: result.organizationId,
      branchId: result.branchId,
      deviceId: result.deviceId,
      syncNodeId: result.syncNodeId,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const prepareDeviceKey = async (
  requestId: string
): Promise<{
  publicKey: string;
  encryptedPrivateKey: Buffer;
  enrolled?: {
    organizationId: string;
    branchId: string;
    deviceId: string;
    syncNodeId: string;
  };
}> => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{
      enrollment_status: string;
      enrollment_request_id: string | null;
      pending_enrollment_request_id: string | null;
      pending_device_private_key_ciphertext: Buffer | null;
      pending_device_public_key: string | null;
      organization_id: string | null;
      branch_id: string | null;
      device_id: string | null;
      sync_node_id: string | null;
    }>(
      `SELECT enrollment_status, enrollment_request_id,
              pending_enrollment_request_id,
              pending_device_private_key_ciphertext, pending_device_public_key,
              organization_id, branch_id, device_id, sync_node_id
       FROM local_installation WHERE id = 1 FOR UPDATE`
    );
    const current = result.rows[0];
    if (!current) throw new AuthError("DEVICE_NOT_ENROLLED", "Local installation is unavailable.", 503);
    if (current.enrollment_status === "active") {
      if (
        current.enrollment_request_id !== requestId ||
        !current.organization_id ||
        !current.branch_id ||
        !current.device_id ||
        !current.sync_node_id
      ) {
        throw new AuthError("DEVICE_ALREADY_ENROLLED", "This Local backend is already enrolled.", 409);
      }
      await client.query("COMMIT");
      return {
        publicKey: "",
        encryptedPrivateKey: Buffer.alloc(0),
        enrolled: {
          organizationId: current.organization_id,
          branchId: current.branch_id,
          deviceId: current.device_id,
          syncNodeId: current.sync_node_id,
        },
      };
    }
    if (current.pending_enrollment_request_id) {
      if (
        current.pending_enrollment_request_id !== requestId ||
        !current.pending_device_public_key ||
        !current.pending_device_private_key_ciphertext
      ) {
        throw new AuthError(
          "DEVICE_ENROLLMENT_PENDING",
          "Retry the same device enrollment request before starting another.",
          409
        );
      }
      const prepared = {
        publicKey: current.pending_device_public_key,
        encryptedPrivateKey: current.pending_device_private_key_ciphertext,
      };
      await client.query("COMMIT");
      return prepared;
    }

    const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const privateKey = pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const publicKey = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
    const encryptedPrivateKey = encryptDeviceKey(privateKey);
    await client.query(
      `UPDATE local_installation
       SET pending_enrollment_request_id = $1,
           pending_device_private_key_ciphertext = $2,
           pending_device_public_key = $3
       WHERE id = 1`,
      [requestId, encryptedPrivateKey, publicKey]
    );
    await client.query("COMMIT");
    return { publicKey, encryptedPrivateKey };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const activateUser = async (
  activationToken: string,
  password: string,
  requestId: string
) => {
  const cloudResult = await cloudRequest<{ grantToken: string }>(
    "/auth/activations/claim",
    { activationToken, requestId }
  );
  const claims = verifyCloudToken(
    cloudResult.grantToken,
    CLOUD_ACTIVATION_AUDIENCE
  ) as ActivationClaims;
  const now = Date.now();
  const authorizedAt = Date.parse(claims.cloudAuthorizedAt);
  const validUntil = Date.parse(claims.offlineValidUntil);
  if (
    !claims.activationId ||
    claims.requestId !== requestId ||
    !claims.globalUserId ||
    !claims.organizationId ||
    !claims.branchId ||
    !claims.active ||
    !Array.isArray(claims.permissions) ||
    !Number.isFinite(authorizedAt) ||
    Math.abs(now - authorizedAt) > CLOCK_SKEW_MS ||
    validUntil <= now ||
    validUntil - authorizedAt > OFFLINE_LEASE_MS + CLOCK_SKEW_MS
  ) {
    throw new AuthError("CLOUD_ASSERTION_INVALID", "Cloud activation assertion is invalid.", 401);
  }

  const verifier = await hashPassword(password);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      claims.activationId,
    ]);
    const installation = await getInstallation(client);
    if (
      installation.organization_id !== claims.organizationId ||
      installation.branch_id !== claims.branchId
    ) {
      throw new AuthError("BRANCH_MISMATCH", "Activation is not assigned to this branch.", 403);
    }
    const used = await client.query<{
      request_id: string;
      global_user_id: string;
    }>(
      `SELECT request_id, global_user_id
       FROM local_activation_records WHERE activation_id = $1 FOR UPDATE`,
      [claims.activationId]
    );
    if (used.rowCount) {
      if (
        used.rows[0].request_id === requestId &&
        used.rows[0].global_user_id === claims.globalUserId
      ) {
        await client.query("COMMIT");
        return { activated: true, globalUserId: claims.globalUserId };
      }
      throw new AuthError("ACTIVATION_ALREADY_USED", "Activation credential has already been used.", 409);
    }
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO app_users (
         name, email, password_hash, role, is_active, global_user_id,
         organization_id, cloud_revision, auth_epoch
       )
       VALUES ($1, $2, $3, $4, TRUE, $5, $6, $7, $8)
       ON CONFLICT (global_user_id) DO UPDATE
         SET name = EXCLUDED.name, email = EXCLUDED.email,
             role = EXCLUDED.role, is_active = TRUE,
             cloud_revision = EXCLUDED.cloud_revision,
             auth_epoch = EXCLUDED.auth_epoch
       RETURNING id`,
      [
        claims.name,
        claims.email,
        LOCAL_PASSWORD_SENTINEL,
        claims.role,
        claims.globalUserId,
        claims.organizationId,
        claims.revision,
        claims.authEpoch,
      ]
    );
    const userId = inserted.rows[0].id;
    const existingCredential = await client.query<{ credential_version: number }>(
      `SELECT credential_version
       FROM local_user_credentials WHERE app_user_id = $1 FOR UPDATE`,
      [userId]
    );
    const credentialVersion = existingCredential.rowCount
      ? Number(existingCredential.rows[0].credential_version) + 1
      : 1;
    const eventType = existingCredential.rowCount
      ? "password_reset_applied"
      : "activation_completed";
    await client.query(
      `INSERT INTO local_activation_records (activation_id, request_id, global_user_id, branch_id)
       VALUES ($1, $2, $3, $4)`,
      [claims.activationId, requestId, claims.globalUserId, claims.branchId]
    );
    await client.query(
      `INSERT INTO local_user_credentials (app_user_id, password_verifier, credential_version)
       VALUES ($1, $2, $3)
       ON CONFLICT (app_user_id) DO UPDATE
         SET password_verifier = EXCLUDED.password_verifier,
             credential_version = EXCLUDED.credential_version,
             changed_at = NOW()`,
      [userId, verifier, credentialVersion]
    );
    await client.query(
      `INSERT INTO user_branch_grants (
         organization_id, global_user_id, branch_id, role, permissions,
         revision, auth_epoch, valid_from, offline_valid_until, signed_payload,
         is_active
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE)
       ON CONFLICT (global_user_id, branch_id) DO UPDATE
         SET role = EXCLUDED.role, permissions = EXCLUDED.permissions,
             revision = EXCLUDED.revision, auth_epoch = EXCLUDED.auth_epoch,
             valid_from = EXCLUDED.valid_from,
             offline_valid_until = EXCLUDED.offline_valid_until,
             signed_payload = EXCLUDED.signed_payload, is_active = TRUE`,
      [
        claims.organizationId,
        claims.globalUserId,
        claims.branchId,
        claims.role,
        JSON.stringify(claims.permissions),
        claims.revision,
        claims.authEpoch,
        new Date(authorizedAt),
        new Date(validUntil),
        Buffer.from(cloudResult.grantToken),
      ]
    );
    await client.query(
      `UPDATE local_authorization_state
       SET last_cloud_authorized_at = $1, offline_lease_expires_at = $2,
           clock_rollback_detected = FALSE, last_server_time_at = NOW(),
           updated_at = NOW()
       WHERE id = 1`,
      [new Date(authorizedAt), new Date(validUntil)]
    );
    await client.query(
      `INSERT INTO local_auth_audit_log (
         id, app_user_id, event_type, credential_version
       ) VALUES ($1, $2, $3, $4)`,
      [randomUUID(), userId, eventType, credentialVersion]
    );
    await client.query("COMMIT");
    return { activated: true, globalUserId: claims.globalUserId };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const changePassword = async (
  principal: LocalPrincipal,
  currentPassword: string,
  newPassword: string
) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{
      id: string;
      password_verifier: string;
      credential_version: number;
    }>(
      `SELECT u.id, c.password_verifier, c.credential_version
       FROM app_users u
       JOIN local_user_credentials c ON c.app_user_id = u.id
       WHERE u.id = $1 AND u.global_user_id = $2
         AND u.is_active = TRUE FOR UPDATE OF c`,
      [principal.userId, principal.globalUserId]
    );
    const user = result.rows[0];
    if (!user || !(await verifyPassword(currentPassword, user.password_verifier))) {
      throw new AuthError("INVALID_CREDENTIALS", "Current password is incorrect.", 401);
    }
    const verifier = await hashPassword(newPassword);
    const version = Number(user.credential_version) + 1;
    await client.query(
      `UPDATE local_user_credentials
       SET password_verifier = $1, credential_version = $2, changed_at = NOW()
       WHERE app_user_id = $3`,
      [verifier, version, user.id]
    );
    await client.query(
      `INSERT INTO local_auth_audit_log (
         id, app_user_id, event_type, credential_version
       ) VALUES ($1, $2, 'password_changed', $3)`,
      [randomUUID(), user.id, version]
    );
    await client.query("COMMIT");
    return { changed: true };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const verifyLocalSession = (token: string): LocalPrincipal => {
  try {
    const payload = jwt.verify(token, getLocalJwtSecret(), {
      algorithms: ["HS256"],
      issuer: LOCAL_ISSUER,
      audience: LOCAL_AUDIENCE,
      clockTolerance: 30,
    });
    if (!payload || typeof payload === "string") throw new Error("Invalid token.");
    const claims = payload as JwtPayload & {
      globalUserId?: string;
      organizationId?: string;
      branchId?: string;
      deviceId?: string;
      role?: UserRole;
      permissions?: string[];
      authEpoch?: number;
      sessionEpoch?: number;
    };
    if (
      !claims.sub ||
      !claims.globalUserId ||
      !claims.organizationId ||
      !claims.branchId ||
      !claims.deviceId ||
      !["admin", "employee"].includes(claims.role || "") ||
      !Array.isArray(claims.permissions) ||
      typeof claims.sessionEpoch !== "number" ||
      !Number.isSafeInteger(claims.sessionEpoch)
    ) {
      throw new Error("Incomplete token.");
    }
    return {
      userId: claims.sub,
      globalUserId: claims.globalUserId,
      name: String(claims.name || ""),
      email: String(claims.email || ""),
      role: claims.role!,
      organizationId: claims.organizationId,
      branchId: claims.branchId,
      deviceId: claims.deviceId,
      permissions: claims.permissions.filter((permission): permission is string => typeof permission === "string"),
      authEpoch: Number(claims.authEpoch || 0),
      sessionEpoch: claims.sessionEpoch,
    };
  } catch {
    throw new AuthError("UNAUTHORIZED", "A valid Local session is required.", 401);
  }
};

export const authorizeLocalAction = async (
  principal: LocalPrincipal,
  permission: string,
  allowSafeStop = false
): Promise<boolean> => {
  const client = await pool.connect();
  try {
    if (allowSafeStop) {
      const installation = await client.query(
        `SELECT 1 FROM local_installation
         WHERE id = 1 AND enrollment_status IN ('active', 'revoked')
           AND organization_id = $1 AND branch_id = $2 AND device_id = $3`,
        [principal.organizationId, principal.branchId, principal.deviceId]
      );
      if (!installation.rowCount) return false;
    } else {
      const installation = await getInstallation(client);
      if (
        installation.organization_id !== principal.organizationId ||
        installation.branch_id !== principal.branchId ||
        installation.device_id !== principal.deviceId
      ) {
        return false;
      }
    }
    const result = await client.query<{
      active: boolean;
      user_auth_epoch: number | string;
      user_session_epoch: number | string;
      auth_epoch: number | string;
      revision: number;
      permissions: string[];
      grant_active: boolean | null;
      offline_lease_expires_at: Date | null;
      clock_rollback_detected: boolean;
    }>(
      `SELECT u.is_active AS active, u.auth_epoch AS user_auth_epoch,
              u.session_epoch AS user_session_epoch,
              g.auth_epoch, g.revision, g.permissions, g.is_active AS grant_active,
              a.offline_lease_expires_at, a.clock_rollback_detected
       FROM app_users u
       LEFT JOIN user_branch_grants g
         ON g.global_user_id = u.global_user_id
        AND g.organization_id = u.organization_id
        AND g.branch_id = $3
       CROSS JOIN local_authorization_state a
       WHERE u.id = $1 AND u.global_user_id = $2 AND a.id = 1`,
      [principal.userId, principal.globalUserId, principal.branchId]
    );
    const current = result.rows[0];
    const clockRollbackDetected = await recordServerClock(client);
    const leaseValid =
      current?.offline_lease_expires_at &&
      new Date() < new Date(current.offline_lease_expires_at) &&
      !current.clock_rollback_detected &&
      !clockRollbackDetected;
    if (allowSafeStop) return Boolean(current);
    return Boolean(
      current?.active &&
        current.grant_active &&
        Number(current.user_auth_epoch) === principal.authEpoch &&
      Number(current.user_session_epoch) === principal.sessionEpoch &&
        Number(current.auth_epoch) === principal.authEpoch &&
        leaseValid &&
        Array.isArray(current.permissions) &&
        current.permissions.includes(permission)
    );
  } finally {
    client.release();
  }
};

export const isLocalPrincipalBoundToInstallation = async (
  principal: LocalPrincipal
): Promise<boolean> => {
  const result = await pool.query<{
    organization_id: string | null;
    branch_id: string | null;
    device_id: string | null;
    enrollment_status: string;
    session_epoch: number | string;
  }>(
    `SELECT i.organization_id, i.branch_id, i.device_id,
            i.enrollment_status, u.session_epoch
     FROM local_installation i
     JOIN app_users u ON u.id = $1 AND u.global_user_id = $2
     WHERE i.id = 1`,
    [principal.userId, principal.globalUserId]
  );
  const installation = result.rows[0];
  return Boolean(
    (installation?.enrollment_status === "active" ||
      installation?.enrollment_status === "revoked") &&
      installation.organization_id === principal.organizationId &&
      installation.branch_id === principal.branchId &&
      installation.device_id === principal.deviceId &&
      Number(installation.session_epoch) === principal.sessionEpoch
  );
};

export const isLocalSessionEpochCurrent = async (
  principal: LocalPrincipal
): Promise<boolean> => {
  const result = await pool.query<{ session_epoch: number | string }>(
    `SELECT session_epoch FROM app_users
     WHERE id = $1 AND global_user_id = $2`,
    [principal.userId, principal.globalUserId]
  );
  return Number(result.rows[0]?.session_epoch) === principal.sessionEpoch;
};

export const revokeLocalSession = async (
  principal: LocalPrincipal
): Promise<void> => {
  await pool.query(
    `UPDATE app_users SET session_epoch = session_epoch + 1
     WHERE id = $1 AND global_user_id = $2 AND session_epoch = $3`,
    [principal.userId, principal.globalUserId, principal.sessionEpoch]
  );
};

export const getAuthorizationStatus = async (principal: LocalPrincipal) => {
  const result = await pool.query<{
    last_cloud_authorized_at: Date | null;
    offline_lease_expires_at: Date | null;
    policy_version: number;
    clock_rollback_detected: boolean;
  }>(
    `SELECT last_cloud_authorized_at, offline_lease_expires_at,
            policy_version, clock_rollback_detected
     FROM local_authorization_state WHERE id = 1`
  );
  const state = result.rows[0];
  const expiresAt = state?.offline_lease_expires_at
    ? new Date(state.offline_lease_expires_at)
    : null;
  return {
    lastCloudAuthorizedAt: state?.last_cloud_authorized_at ?? null,
    offlineLeaseExpiresAt: expiresAt,
    authorizationValid: Boolean(
      expiresAt && new Date() < expiresAt && !state?.clock_rollback_detected
    ),
    policyVersion: Number(state?.policy_version ?? 0),
    clockRollbackDetected: state?.clock_rollback_detected ?? false,
  };
};

const signedDeviceAssertion = async (): Promise<{ token: string; installation: InstallationRow }> => {
  const client = await pool.connect();
  try {
    const installation = await getInstallation(client);
    if (!installation.device_private_key_ciphertext) {
      throw new AuthError("DEVICE_CREDENTIAL_MISSING", "Device credentials are unavailable.", 503);
    }
    const privateKey = decryptDeviceKey(installation.device_private_key_ciphertext);
    const token = jwt.sign(
      {
        organizationId: installation.organization_id,
        branchId: installation.branch_id,
        deviceId: installation.device_id,
      },
      privateKey,
      {
        algorithm: "RS256",
        subject: installation.sync_node_id!,
        issuer: `sync-node:${installation.sync_node_id}`,
        audience: CLOUD_SYNC_AUDIENCE,
        expiresIn: "120s",
      }
    );
    return { token, installation };
  } finally {
    client.release();
  }
};

export const createSyncNodeAssertion = async (): Promise<{
  token: string;
  syncNodeId: string;
}> => {
  const { token, installation } = await signedDeviceAssertion();
  if (!installation.sync_node_id) {
    throw new AuthError("DEVICE_NOT_ENROLLED", "This Local backend has not been enrolled for a branch.", 403);
  }
  return { token, syncNodeId: installation.sync_node_id };
};

const applyAuthorizationSnapshot = async (
  signedSnapshot: string,
  installation: InstallationRow
): Promise<void> => {
  const payload = verifyCloudToken(
    signedSnapshot,
    `local-auth:${installation.sync_node_id}`
  );
  const snapshot = parseAuthorizationSnapshot(payload);
  if (!snapshot) {
    throw new AuthError("CLOUD_ASSERTION_INVALID", "Cloud authorization snapshot is invalid.", 401);
  }
  const cloudAuthorizedAt = Date.parse(snapshot.cloudAuthorizedAt);
  const localNow = Date.now();
  if (
    snapshot.syncNodeId !== installation.sync_node_id ||
    snapshot.organizationId !== installation.organization_id ||
    snapshot.branchId !== installation.branch_id ||
    !Number.isFinite(cloudAuthorizedAt) ||
    Math.abs(localNow - cloudAuthorizedAt) > CLOCK_SKEW_MS ||
    !Array.isArray(snapshot.users)
  ) {
    throw new AuthError("CLOUD_ASSERTION_INVALID", "Cloud authorization snapshot is invalid.", 401);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const grant of snapshot.users) {
      const validFrom = Date.parse(grant.validFrom);
      const validUntil = Date.parse(grant.offlineValidUntil);
      if (
        !grant.globalUserId ||
        !Number.isFinite(validFrom) ||
        !Number.isFinite(validUntil) ||
        validUntil < cloudAuthorizedAt ||
        validUntil - cloudAuthorizedAt > OFFLINE_LEASE_MS + CLOCK_SKEW_MS
      ) {
        throw new AuthError("CLOUD_ASSERTION_INVALID", "Cloud authorization grant is invalid.", 401);
      }
      const user = await client.query<{ id: string }>(
        `INSERT INTO app_users (
           name, email, password_hash, role, is_active, global_user_id,
           organization_id, cloud_revision, auth_epoch
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (global_user_id) DO UPDATE
           SET name = EXCLUDED.name, email = EXCLUDED.email,
               role = EXCLUDED.role, is_active = EXCLUDED.is_active,
               cloud_revision = EXCLUDED.cloud_revision,
               auth_epoch = EXCLUDED.auth_epoch
         RETURNING id`,
        [
          grant.name,
          grant.email,
          LOCAL_PASSWORD_SENTINEL,
          grant.role,
          grant.active && grant.activated,
          grant.globalUserId,
          installation.organization_id,
          grant.revision,
          grant.authEpoch,
        ]
      );
      await client.query(
        `INSERT INTO user_branch_grants (
           organization_id, global_user_id, branch_id, role, permissions,
           revision, auth_epoch, valid_from, offline_valid_until,
           signed_payload, is_active
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (global_user_id, branch_id) DO UPDATE
           SET role = EXCLUDED.role, permissions = EXCLUDED.permissions,
               revision = EXCLUDED.revision, auth_epoch = EXCLUDED.auth_epoch,
               valid_from = EXCLUDED.valid_from,
               offline_valid_until = EXCLUDED.offline_valid_until,
               signed_payload = EXCLUDED.signed_payload,
               is_active = EXCLUDED.is_active`,
        [
          installation.organization_id,
          grant.globalUserId,
          installation.branch_id,
          grant.role,
          JSON.stringify(grant.permissions),
          grant.revision,
          grant.authEpoch,
          new Date(validFrom),
          new Date(validUntil),
          Buffer.from(signedSnapshot),
          grant.active,
        ]
      );
      if (!grant.active) {
        await client.query(
          `INSERT INTO local_auth_audit_log (id, app_user_id, event_type, metadata)
           VALUES ($1, $2, 'authorization_revoked', '{"source":"cloud-sync"}')`,
          [randomUUID(), user.rows[0].id]
        );
      }
    }
    if (!snapshot.deviceActive) {
      await client.query(
        `UPDATE cashier_devices SET status = 'revoked'
         WHERE id = $1 AND branch_id = $2`,
        [installation.device_id, installation.branch_id]
      );
      await client.query(
        `UPDATE sync_nodes SET status = 'revoked'
         WHERE id = $1 AND branch_id = $2`,
        [installation.sync_node_id, installation.branch_id]
      );
      await client.query(
        `UPDATE local_installation SET enrollment_status = 'revoked'
         WHERE id = 1 AND device_id = $1`,
        [installation.device_id]
      );
    }
    const leaseExpiresAt = new Date(cloudAuthorizedAt + OFFLINE_LEASE_MS);
    await client.query(
      `UPDATE local_authorization_state
       SET last_cloud_authorized_at = $1, offline_lease_expires_at = $2,
           policy_version = $3, clock_rollback_detected = FALSE,
           last_server_time_at = $4,
           updated_at = NOW()
       WHERE id = 1`,
      [
        new Date(cloudAuthorizedAt),
        leaseExpiresAt,
        snapshot.policyVersion,
        new Date(cloudAuthorizedAt),
      ]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const parseAuthorizationSnapshot = (
  payload: JwtPayload & Record<string, unknown>
): AuthorizationSnapshot | null => {
  const users = payload.users;
  if (
    typeof payload.syncNodeId !== "string" ||
    typeof payload.organizationId !== "string" ||
    typeof payload.branchId !== "string" ||
    typeof payload.deviceActive !== "boolean" ||
    typeof payload.cloudAuthorizedAt !== "string" ||
    typeof payload.policyVersion !== "number" ||
    !Array.isArray(users)
  ) {
    return null;
  }
  const parsedUsers: AuthorizationSnapshot["users"] = [];
  for (const candidate of users as unknown[]) {
    if (
      typeof candidate !== "object" ||
      candidate === null ||
      !("globalUserId" in candidate) ||
      !("name" in candidate) ||
      !("email" in candidate) ||
      !("role" in candidate) ||
      !("active" in candidate) ||
      !("authEpoch" in candidate) ||
      !("revision" in candidate) ||
      !("permissions" in candidate) ||
      !("validFrom" in candidate) ||
      !("offlineValidUntil" in candidate)
    ) {
      return null;
    }
    const user = candidate as {
      globalUserId: unknown;
      name: unknown;
      email: unknown;
      role: unknown;
      active: unknown;
      activated: unknown;
      authEpoch: unknown;
      revision: unknown;
      permissions: unknown;
      validFrom: unknown;
      offlineValidUntil: unknown;
    };
    if (
      typeof user.globalUserId !== "string" ||
      typeof user.name !== "string" ||
      typeof user.email !== "string" ||
      (user.role !== "admin" && user.role !== "employee") ||
      typeof user.active !== "boolean" ||
      typeof user.activated !== "boolean" ||
      typeof user.authEpoch !== "number" ||
      typeof user.revision !== "number" ||
      !Array.isArray(user.permissions) ||
      user.permissions.some((permission: unknown) => typeof permission !== "string") ||
      typeof user.validFrom !== "string" ||
      typeof user.offlineValidUntil !== "string"
    ) {
      return null;
    }
    parsedUsers.push({
      globalUserId: user.globalUserId,
      name: user.name,
      email: user.email,
      role: user.role,
      active: user.active,
      activated: user.activated,
      authEpoch: user.authEpoch,
      revision: user.revision,
      permissions: user.permissions.filter(
        (permission): permission is string => typeof permission === "string"
      ),
      validFrom: user.validFrom,
      offlineValidUntil: user.offlineValidUntil,
    });
  }
  return {
    syncNodeId: payload.syncNodeId,
    organizationId: payload.organizationId,
    branchId: payload.branchId,
    deviceActive: payload.deviceActive,
    cloudAuthorizedAt: payload.cloudAuthorizedAt,
    policyVersion: payload.policyVersion,
    users: parsedUsers,
  };
};

export const synchronizeAuthorization = async (): Promise<void> => {
  const { token, installation } = await signedDeviceAssertion();
  const response = await fetch(`${cloudApi()}/api/auth/authorization-sync`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: "{}",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => {
    throw new AuthError("CLOUD_UNAVAILABLE", "Cloud authorization is unavailable.", 503);
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !payload || typeof payload !== "object") {
    throw new AuthError("CLOUD_REJECTED", "Cloud authorization sync failed.", 503);
  }
  const envelope = payload as { status?: string; data?: { signedSnapshot?: string } };
  if (envelope.status !== "success" || !envelope.data?.signedSnapshot) {
    throw new AuthError("CLOUD_REJECTED", "Cloud authorization sync failed.", 503);
  }
  await applyAuthorizationSnapshot(envelope.data.signedSnapshot, installation);
};

export const startAuthorizationSync = (): NodeJS.Timeout => {
  const synchronize = () => {
    void synchronizeAuthorization().catch((error: unknown) => {
      const code = error instanceof AuthError ? error.code : "AUTHORIZATION_SYNC_FAILED";
      console.warn(`[Authorization] Cloud sync failed (${code}).`);
    });
  };
  const timer = setInterval(synchronize, 5 * 60 * 1000);
  synchronize();
  return timer;
};
