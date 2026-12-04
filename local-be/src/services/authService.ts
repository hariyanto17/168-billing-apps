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
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";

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
type DbClient = Prisma.TransactionClient;

interface InstallationRow {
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
  client: DbClient
): Promise<InstallationRow> => {
  const row = await client.localInstallation.findUnique({
    where: { id: 1 },
    include: {
      device: { select: { status: true } },
      syncNode: { select: { status: true } },
    },
  });
  if (
    !row ||
    row.enrollmentStatus !== "active" ||
    !row.organizationId ||
    !row.branchId ||
    !row.deviceId ||
    !row.syncNodeId ||
    row.device?.status !== "active" ||
    row.syncNode?.status !== "active"
  ) {
    throw new AuthError(
      "DEVICE_NOT_ENROLLED",
      "This Local backend has not been enrolled for a branch.",
      403
    );
  }
  return {
    organization_id: row.organizationId,
    branch_id: row.branchId,
    device_id: row.deviceId,
    sync_node_id: row.syncNodeId,
    enrollment_status: row.enrollmentStatus,
    device_private_key_ciphertext: row.devicePrivateKeyCiphertext
      ? Buffer.from(row.devicePrivateKeyCiphertext)
      : null,
    device_status: row.device?.status ?? null,
    sync_node_status: row.syncNode?.status ?? null,
  };
};

const lockInstallation = async (
  tx: Prisma.TransactionClient
): Promise<void> => {
  // Prisma has no row-lock API; serialize all enrollment state transitions on the singleton row.
  await tx.$queryRaw<Array<{ id: number }>>`
    SELECT id FROM local_installation WHERE id = ${1} FOR UPDATE
  `;
};

const lockAuthorizationState = async (
  tx: Prisma.TransactionClient
): Promise<void> => {
  // Prisma has no row-lock API; the lock keeps the monotonic clock update atomic.
  await tx.$queryRaw<Array<{ id: number }>>`
    SELECT id FROM local_authorization_state WHERE id = ${1} FOR UPDATE
  `;
};

const recordServerClock = async (): Promise<boolean> =>
  prisma.$transaction(async (tx) => {
    await lockAuthorizationState(tx);
    const state = await tx.localAuthorizationState.findUnique({
      where: { id: 1 },
    });
    if (!state) return true;

    const now = new Date();
    const clockRollbackDetected =
      state.clockRollbackDetected ||
      (state.lastServerTimeAt !== null &&
        now.getTime() < state.lastServerTimeAt.getTime() - CLOCK_SKEW_MS);
    const lastServerTimeAt =
      state.lastServerTimeAt && state.lastServerTimeAt > now
        ? state.lastServerTimeAt
        : now;
    const updated = await tx.localAuthorizationState.update({
      where: { id: 1 },
      data: {
        clockRollbackDetected,
        lastServerTimeAt,
        updatedAt: now,
      },
      select: { clockRollbackDetected: true },
    });
    return updated.clockRollbackDetected;
  });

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
  const clockRollbackDetected = await recordServerClock();
  if (clockRollbackDetected) {
    throw new AuthError(
      "CLOCK_ROLLBACK_DETECTED",
      "Local clock changed unexpectedly; authorization sync is required.",
      403
    );
  }

  const authState = await prisma.localAuthorizationState.findUnique({
    where: { id: 1 },
    select: {
      offlineLeaseExpiresAt: true,
      clockRollbackDetected: true,
    },
  });
  if (
    !authState ||
    authState.clockRollbackDetected ||
    !authState.offlineLeaseExpiresAt ||
    now >= authState.offlineLeaseExpiresAt
  ) {
    throw new AuthError(
      "OFFLINE_LEASE_EXPIRED",
      "Local authorization has expired. Connect to Cloud before signing in.",
      403
    );
  }

  const installation = await getInstallation(prisma);
  const organizationId = installation.organization_id;
  const branchId = installation.branch_id;
  if (!organizationId || !branchId) {
    throw new AuthError("DEVICE_NOT_ENROLLED", "Local branch identity is unavailable.", 403);
  }
  const row = await prisma.appUser.findFirst({
    where: {
      email: { equals: email.trim(), mode: "insensitive" },
      organizationId,
      isActive: true,
      credentials: { isNot: null },
      grants: {
        some: {
          organizationId,
          branchId,
          isActive: true,
          offlineValidUntil: { gt: now },
        },
      },
    },
    select: {
      id: true,
      globalUserId: true,
      name: true,
      email: true,
      sessionEpoch: true,
      credentials: { select: { passwordVerifier: true } },
      grants: {
        where: {
          organizationId,
          branchId,
          isActive: true,
          offlineValidUntil: { gt: now },
        },
        select: {
          role: true,
          permissions: true,
          authEpoch: true,
          branch: {
            select: { name: true, code: true, businessTimezone: true },
          },
        },
      },
    },
  });
  const grant = row?.grants[0];
  const credentials = row?.credentials;
  if (
    !row ||
    !grant ||
    !credentials ||
    !(await verifyPassword(password, credentials.passwordVerifier))
  ) {
    throw new AuthError("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
  }

  const user: AuthUser = {
    id: String(row.id),
    globalUserId: row.globalUserId!,
    name: row.name,
    email: row.email,
    role: grant.role as UserRole,
    isActive: true,
    organizationId,
    branchId,
    deviceId: installation.device_id!,
    permissions: Array.isArray(grant.permissions)
      ? grant.permissions.filter(
          (permission: unknown): permission is string =>
            typeof permission === "string"
        )
      : [],
    branch: {
      id: branchId,
      code: grant.branch.code,
      name: grant.branch.name,
      businessTimezone: grant.branch.businessTimezone,
    },
  };
  const token = issueSession(
    user,
    Number(grant.authEpoch),
    Number(row.sessionEpoch)
  );
  return { user, token, sessionMaxAge: sessionCookieMaxAge };
};

export const getAuthenticatedUser = async (principal: LocalPrincipal) => {
  const user = await prisma.appUser.findFirst({
    where: {
      id: BigInt(principal.userId),
      globalUserId: principal.globalUserId,
      organizationId: principal.organizationId,
    },
    select: {
      id: true,
      globalUserId: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      organizationId: true,
    },
  });
  if (!user) {
    throw new AuthError("UNAUTHORIZED", "Local user is no longer available.", 401);
  }
  const branch = await prisma.branch.findFirst({
    where: {
      id: principal.branchId,
      organizationId: user.organizationId!,
    },
    select: { name: true, code: true, businessTimezone: true },
  });
  if (!branch) {
    throw new AuthError("UNAUTHORIZED", "Local user is no longer available.", 401);
  }
  return {
    id: String(user.id),
    globalUserId: user.globalUserId!,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    organizationId: user.organizationId!,
    branchId: principal.branchId,
    deviceId: principal.deviceId,
    branch: {
      id: principal.branchId,
      name: branch.name,
      code: branch.code,
      businessTimezone: branch.businessTimezone,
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

  return prisma.$transaction(async (tx) => {
    await lockInstallation(tx);
    const current = await tx.localInstallation.findUnique({
      where: { id: 1 },
      select: {
        enrollmentStatus: true,
        pendingEnrollmentRequestId: true,
      },
    });
    if (
      !current ||
      current.enrollmentStatus !== "unregistered" ||
      current.pendingEnrollmentRequestId !== requestId
    ) {
      throw new AuthError("DEVICE_ALREADY_ENROLLED", "This Local backend is already enrolled.", 409);
    }
    await tx.organization.upsert({
      where: { id: result.organizationId },
      create: { id: result.organizationId, name: result.organizationName },
      update: {},
    });
    await tx.branch.upsert({
      where: { id: result.branchId },
      create: {
        id: result.branchId,
        organizationId: result.organizationId,
        code: result.branchCode,
        name: result.branchName,
        businessTimezone: result.businessTimezone,
      },
      update: {},
    });
    await tx.cashierDevice.upsert({
      where: { id: result.deviceId },
      create: {
        id: result.deviceId,
        branchId: result.branchId,
        label: label.trim(),
        status: "active",
      },
      update: {},
    });
    await tx.syncNode.upsert({
      where: { id: result.syncNodeId },
      create: {
        id: result.syncNodeId,
        branchId: result.branchId,
        status: "active",
        cashierDeviceId: result.deviceId,
      },
      update: {},
    });
    await tx.localInstallation.update({
      where: { id: 1 },
      data: {
        organizationId: result.organizationId,
        branchId: result.branchId,
        deviceId: result.deviceId,
        syncNodeId: result.syncNodeId,
        devicePrivateKeyCiphertext: Uint8Array.from(
          preparation.encryptedPrivateKey
        ),
        enrollmentRequestId: requestId,
        pendingEnrollmentRequestId: null,
        pendingDevicePrivateKeyCiphertext: null,
        pendingDevicePublicKey: null,
        enrollmentStatus: "active",
        enrolledAt: new Date(),
      },
    });
    return {
      organizationId: result.organizationId,
      branchId: result.branchId,
      deviceId: result.deviceId,
      syncNodeId: result.syncNodeId,
    };
  });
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
  return prisma.$transaction(async (tx) => {
    await lockInstallation(tx);
    const current = await tx.localInstallation.findUnique({
      where: { id: 1 },
      select: {
        enrollmentStatus: true,
        enrollmentRequestId: true,
        pendingEnrollmentRequestId: true,
        pendingDevicePrivateKeyCiphertext: true,
        pendingDevicePublicKey: true,
        organizationId: true,
        branchId: true,
        deviceId: true,
        syncNodeId: true,
      },
    });
    if (!current) throw new AuthError("DEVICE_NOT_ENROLLED", "Local installation is unavailable.", 503);
    if (current.enrollmentStatus === "active") {
      if (
        current.enrollmentRequestId !== requestId ||
        !current.organizationId ||
        !current.branchId ||
        !current.deviceId ||
        !current.syncNodeId
      ) {
        throw new AuthError("DEVICE_ALREADY_ENROLLED", "This Local backend is already enrolled.", 409);
      }
      return {
        publicKey: "",
        encryptedPrivateKey: Buffer.alloc(0),
        enrolled: {
          organizationId: current.organizationId,
          branchId: current.branchId,
          deviceId: current.deviceId,
          syncNodeId: current.syncNodeId,
        },
      };
    }
    if (current.pendingEnrollmentRequestId) {
      if (
        current.pendingEnrollmentRequestId !== requestId ||
        !current.pendingDevicePublicKey ||
        !current.pendingDevicePrivateKeyCiphertext
      ) {
        throw new AuthError(
          "DEVICE_ENROLLMENT_PENDING",
          "Retry the same device enrollment request before starting another.",
          409
        );
      }
      const prepared = {
        publicKey: current.pendingDevicePublicKey,
        encryptedPrivateKey: Buffer.from(current.pendingDevicePrivateKeyCiphertext),
      };
      return prepared;
    }

    const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const privateKey = pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const publicKey = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
    const encryptedPrivateKey = encryptDeviceKey(privateKey);
    await tx.localInstallation.update({
      where: { id: 1 },
      data: {
        pendingEnrollmentRequestId: requestId,
        pendingDevicePrivateKeyCiphertext: Uint8Array.from(encryptedPrivateKey),
        pendingDevicePublicKey: publicKey,
      },
    });
    return { publicKey, encryptedPrivateKey };
  });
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
  return prisma.$transaction(async (tx) => {
    // Prisma cannot express transaction-scoped advisory locks for idempotent claims.
    await tx.$queryRaw<Array<{ lock: string }>>`
      SELECT pg_advisory_xact_lock(hashtext(${claims.activationId}))::text AS lock
    `;
    const installation = await getInstallation(tx);
    if (
      installation.organization_id !== claims.organizationId ||
      installation.branch_id !== claims.branchId
    ) {
      throw new AuthError("BRANCH_MISMATCH", "Activation is not assigned to this branch.", 403);
    }
    // Keep the existing activation row locked while checking its idempotency record.
    await tx.$queryRaw<Array<{ activation_id: string }>>`
      SELECT activation_id FROM local_activation_records
      WHERE activation_id = ${claims.activationId} FOR UPDATE
    `;
    const used = await tx.localActivationRecord.findUnique({
      where: { activationId: claims.activationId },
      select: { requestId: true, globalUserId: true },
    });
    if (used) {
      if (
        used.requestId === requestId &&
        used.globalUserId === claims.globalUserId
      ) {
        return { activated: true, globalUserId: claims.globalUserId };
      }
      throw new AuthError("ACTIVATION_ALREADY_USED", "Activation credential has already been used.", 409);
    }
    const user = await tx.appUser.upsert({
      where: { globalUserId: claims.globalUserId },
      create: {
        name: claims.name,
        email: claims.email,
        passwordHash: LOCAL_PASSWORD_SENTINEL,
        role: claims.role,
        isActive: true,
        globalUserId: claims.globalUserId,
        organizationId: claims.organizationId,
        cloudRevision: BigInt(claims.revision),
        authEpoch: BigInt(claims.authEpoch),
      },
      update: {
        name: claims.name,
        email: claims.email,
        role: claims.role,
        isActive: true,
        cloudRevision: BigInt(claims.revision),
        authEpoch: BigInt(claims.authEpoch),
      },
      select: { id: true },
    });
    // Lock an existing verifier while assigning the next credential version.
    await tx.$queryRaw<Array<{ app_user_id: bigint }>>`
      SELECT app_user_id FROM local_user_credentials
      WHERE app_user_id = ${user.id} FOR UPDATE
    `;
    const existingCredential = await tx.localUserCredential.findUnique({
      where: { appUserId: user.id },
      select: { credentialVersion: true },
    });
    const credentialVersion = existingCredential
      ? Number(existingCredential.credentialVersion) + 1
      : 1;
    const eventType = existingCredential
      ? "password_reset_applied"
      : "activation_completed";
    await tx.localActivationRecord.create({
      data: {
        activationId: claims.activationId,
        requestId,
        globalUserId: claims.globalUserId,
        branchId: claims.branchId,
      },
    });
    await tx.localUserCredential.upsert({
      where: { appUserId: user.id },
      create: {
        appUserId: user.id,
        passwordVerifier: verifier,
        credentialVersion: BigInt(credentialVersion),
      },
      update: {
        passwordVerifier: verifier,
        credentialVersion: BigInt(credentialVersion),
        changedAt: new Date(),
      },
    });
    await tx.userBranchGrant.upsert({
      where: {
        globalUserId_branchId: {
          globalUserId: claims.globalUserId,
          branchId: claims.branchId,
        },
      },
      create: {
        organizationId: claims.organizationId,
        globalUserId: claims.globalUserId,
        branchId: claims.branchId,
        role: claims.role,
        permissions: claims.permissions,
        revision: BigInt(claims.revision),
        authEpoch: BigInt(claims.authEpoch),
        validFrom: new Date(authorizedAt),
        offlineValidUntil: new Date(validUntil),
        signedPayload: Uint8Array.from(Buffer.from(cloudResult.grantToken)),
        isActive: true,
      },
      update: {
        role: claims.role,
        permissions: claims.permissions,
        revision: BigInt(claims.revision),
        authEpoch: BigInt(claims.authEpoch),
        validFrom: new Date(authorizedAt),
        offlineValidUntil: new Date(validUntil),
        signedPayload: Uint8Array.from(Buffer.from(cloudResult.grantToken)),
        isActive: true,
      },
    });
    await tx.localAuthorizationState.updateMany({
      where: { id: 1 },
      data: {
        lastCloudAuthorizedAt: new Date(authorizedAt),
        offlineLeaseExpiresAt: new Date(validUntil),
        clockRollbackDetected: false,
        lastServerTimeAt: new Date(),
        updatedAt: new Date(),
      },
    });
    await tx.localAuthAuditLog.create({
      data: {
        id: randomUUID(),
        appUserId: user.id,
        eventType,
        credentialVersion: BigInt(credentialVersion),
      },
    });
    return { activated: true, globalUserId: claims.globalUserId };
  });
};

export const changePassword = async (
  principal: LocalPrincipal,
  currentPassword: string,
  newPassword: string
) => {
  return prisma.$transaction(async (tx) => {
    const userId = BigInt(principal.userId);
    // Prisma has no row-lock API; lock only the credential row before verifying and replacing it.
    const locked = await tx.$queryRaw<Array<{ app_user_id: bigint }>>`
      SELECT c.app_user_id
      FROM app_users u
      JOIN local_user_credentials c ON c.app_user_id = u.id
      WHERE u.id = ${userId}
        AND u.global_user_id = ${principal.globalUserId}
        AND u.is_active = TRUE
      FOR UPDATE OF c
    `;
    const user = locked.length
      ? await tx.appUser.findFirst({
          where: {
            id: userId,
            globalUserId: principal.globalUserId,
            isActive: true,
          },
          select: {
            id: true,
            credentials: {
              select: {
                passwordVerifier: true,
                credentialVersion: true,
              },
            },
          },
        })
      : null;
    const credentials = user?.credentials;
    if (
      !user ||
      !credentials ||
      !(await verifyPassword(currentPassword, credentials.passwordVerifier))
    ) {
      throw new AuthError("INVALID_CREDENTIALS", "Current password is incorrect.", 401);
    }
    const verifier = await hashPassword(newPassword);
    const version = Number(credentials.credentialVersion) + 1;
    await tx.localUserCredential.update({
      where: { appUserId: user.id },
      data: {
        passwordVerifier: verifier,
        credentialVersion: BigInt(version),
        changedAt: new Date(),
      },
    });
    await tx.localAuthAuditLog.create({
      data: {
        id: randomUUID(),
        appUserId: user.id,
        eventType: "password_changed",
        credentialVersion: BigInt(version),
      },
    });
    return { changed: true };
  });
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
  if (allowSafeStop) {
    const installation = await prisma.localInstallation.findFirst({
      where: {
        id: 1,
        enrollmentStatus: { in: ["active", "revoked"] },
        organizationId: principal.organizationId,
        branchId: principal.branchId,
        deviceId: principal.deviceId,
      },
      select: { id: true },
    });
    if (!installation) return false;
  } else {
    const installation = await getInstallation(prisma);
    if (
      installation.organization_id !== principal.organizationId ||
      installation.branch_id !== principal.branchId ||
      installation.device_id !== principal.deviceId
    ) {
      return false;
    }
  }

  const [user, authorizationState] = await Promise.all([
    prisma.appUser.findFirst({
      where: {
        id: BigInt(principal.userId),
        globalUserId: principal.globalUserId,
      },
      select: {
        isActive: true,
        authEpoch: true,
        sessionEpoch: true,
        grants: {
          where: { branchId: principal.branchId },
          select: {
            authEpoch: true,
            permissions: true,
            isActive: true,
          },
        },
      },
    }),
    prisma.localAuthorizationState.findUnique({
      where: { id: 1 },
      select: {
        offlineLeaseExpiresAt: true,
        clockRollbackDetected: true,
      },
    }),
  ]);
  const grant = user?.grants[0];
  const clockRollbackDetected = await recordServerClock();
  const leaseValid =
    authorizationState?.offlineLeaseExpiresAt &&
    new Date() < authorizationState.offlineLeaseExpiresAt &&
    !authorizationState.clockRollbackDetected &&
    !clockRollbackDetected;
  if (allowSafeStop) return Boolean(user && authorizationState);
  return Boolean(
    user?.isActive &&
      grant?.isActive &&
      Number(user.authEpoch) === principal.authEpoch &&
      Number(user.sessionEpoch) === principal.sessionEpoch &&
      Number(grant.authEpoch) === principal.authEpoch &&
      leaseValid &&
      Array.isArray(grant.permissions) &&
      grant.permissions.some((currentPermission: unknown) =>
        typeof currentPermission === "string" &&
        currentPermission === permission
      )
  );
};

export const isLocalPrincipalBoundToInstallation = async (
  principal: LocalPrincipal
): Promise<boolean> => {
  const [installation, user] = await Promise.all([
    prisma.localInstallation.findUnique({
      where: { id: 1 },
      select: {
        organizationId: true,
        branchId: true,
        deviceId: true,
        enrollmentStatus: true,
      },
    }),
    prisma.appUser.findFirst({
      where: {
        id: BigInt(principal.userId),
        globalUserId: principal.globalUserId,
      },
      select: { sessionEpoch: true },
    }),
  ]);
  return Boolean(
    (installation?.enrollmentStatus === "active" ||
      installation?.enrollmentStatus === "revoked") &&
      installation.organizationId === principal.organizationId &&
      installation.branchId === principal.branchId &&
      installation.deviceId === principal.deviceId &&
      Number(user?.sessionEpoch) === principal.sessionEpoch
  );
};

export const isLocalSessionEpochCurrent = async (
  principal: LocalPrincipal
): Promise<boolean> => {
  const user = await prisma.appUser.findFirst({
    where: {
      id: BigInt(principal.userId),
      globalUserId: principal.globalUserId,
    },
    select: { sessionEpoch: true },
  });
  return Number(user?.sessionEpoch) === principal.sessionEpoch;
};

export const revokeLocalSession = async (
  principal: LocalPrincipal
): Promise<void> => {
  await prisma.appUser.updateMany({
    where: {
      id: BigInt(principal.userId),
      globalUserId: principal.globalUserId,
      sessionEpoch: BigInt(principal.sessionEpoch),
    },
    data: { sessionEpoch: { increment: 1n } },
  });
};

export const getAuthorizationStatus = async (principal: LocalPrincipal) => {
  const state = await prisma.localAuthorizationState.findUnique({
    where: { id: 1 },
    select: {
      lastCloudAuthorizedAt: true,
      offlineLeaseExpiresAt: true,
      policyVersion: true,
      clockRollbackDetected: true,
    },
  });
  const expiresAt = state?.offlineLeaseExpiresAt ?? null;
  return {
    lastCloudAuthorizedAt: state?.lastCloudAuthorizedAt ?? null,
    offlineLeaseExpiresAt: expiresAt,
    authorizationValid: Boolean(
      expiresAt && new Date() < expiresAt && !state?.clockRollbackDetected
    ),
    policyVersion: Number(state?.policyVersion ?? 0),
    clockRollbackDetected: state?.clockRollbackDetected ?? false,
  };
};

const signedDeviceAssertion = async (): Promise<{ token: string; installation: InstallationRow }> => {
  const installation = await getInstallation(prisma);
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

  await prisma.$transaction(async (tx) => {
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
      const user = await tx.appUser.upsert({
        where: { globalUserId: grant.globalUserId },
        create: {
          name: grant.name,
          email: grant.email,
          passwordHash: LOCAL_PASSWORD_SENTINEL,
          role: grant.role,
          isActive: grant.active && grant.activated,
          globalUserId: grant.globalUserId,
          organizationId: installation.organization_id!,
          cloudRevision: BigInt(grant.revision),
          authEpoch: BigInt(grant.authEpoch),
        },
        update: {
          name: grant.name,
          email: grant.email,
          role: grant.role,
          isActive: grant.active && grant.activated,
          cloudRevision: BigInt(grant.revision),
          authEpoch: BigInt(grant.authEpoch),
        },
        select: { id: true },
      });
      await tx.userBranchGrant.upsert({
        where: {
          globalUserId_branchId: {
            globalUserId: grant.globalUserId,
            branchId: installation.branch_id!,
          },
        },
        create: {
          organizationId: installation.organization_id!,
          globalUserId: grant.globalUserId,
          branchId: installation.branch_id!,
          role: grant.role,
          permissions: grant.permissions,
          revision: BigInt(grant.revision),
          authEpoch: BigInt(grant.authEpoch),
          validFrom: new Date(validFrom),
          offlineValidUntil: new Date(validUntil),
          signedPayload: Uint8Array.from(Buffer.from(signedSnapshot)),
          isActive: grant.active,
        },
        update: {
          role: grant.role,
          permissions: grant.permissions,
          revision: BigInt(grant.revision),
          authEpoch: BigInt(grant.authEpoch),
          validFrom: new Date(validFrom),
          offlineValidUntil: new Date(validUntil),
          signedPayload: Uint8Array.from(Buffer.from(signedSnapshot)),
          isActive: grant.active,
        },
      });
      if (!grant.active) {
        await tx.localAuthAuditLog.create({
          data: {
            id: randomUUID(),
            appUserId: user.id,
            eventType: "authorization_revoked",
            metadata: { source: "cloud-sync" },
          },
        });
      }
    }
    if (!snapshot.deviceActive) {
      await tx.cashierDevice.updateMany({
        where: {
          id: installation.device_id!,
          branchId: installation.branch_id!,
        },
        data: { status: "revoked" },
      });
      await tx.syncNode.updateMany({
        where: {
          id: installation.sync_node_id!,
          branchId: installation.branch_id!,
        },
        data: { status: "revoked" },
      });
      await tx.localInstallation.updateMany({
        where: { id: 1, deviceId: installation.device_id! },
        data: { enrollmentStatus: "revoked" },
      });
    }
    const leaseExpiresAt = new Date(cloudAuthorizedAt + OFFLINE_LEASE_MS);
    await tx.localAuthorizationState.updateMany({
      where: { id: 1 },
      data: {
        lastCloudAuthorizedAt: new Date(cloudAuthorizedAt),
        offlineLeaseExpiresAt: leaseExpiresAt,
        policyVersion: BigInt(snapshot.policyVersion),
        clockRollbackDetected: false,
        lastServerTimeAt: new Date(cloudAuthorizedAt),
        updatedAt: new Date(),
      },
    });
  });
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
