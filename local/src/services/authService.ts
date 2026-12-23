import argon2 from "argon2";
import {
  createCipheriv,
  createDecipheriv,
  generateKeyPairSync,
  hkdfSync,
  createPublicKey,
  randomBytes,
  randomUUID,
} from "crypto";
import jwt, { JwtPayload } from "jsonwebtoken";
import type { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";

const LOCAL_ISSUER = "api-relay-local";
const LOCAL_AUDIENCE = "local-fe";
const CLOUD_AUTH_ISSUER = "api-relay-cloud-auth";
const CLOUD_AUTH_SNAPSHOT_AUDIENCE = "local-auth-single-installation";
const ACTIVATION_AUDIENCE = "local-auth-activation";
const OFFLINE_LEASE_MS = 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;
const PASSWORD_SENTINEL = "!local-argon2-verifier-only!";

export type UserRole = "employee";

export interface AuthUser {
  id: string;
  globalUserId: string;
  name: string;
  email: string;
  role: "employee";
  isActive: boolean;
  installationId: string;
  deviceId: string;
  permissions: string[];
}

export interface LocalPrincipal {
  userId: string;
  globalUserId: string;
  name: string;
  email: string;
  role: "employee";
  installationId: string;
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
  }
}

interface InstallationIdentity {
  installationId: string;
  deviceId: string;
}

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
      "Argon2id parameters are outside the supported range.",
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

const localJwtSecret = (): string => {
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

const getDeviceProvisioningSecret = (): string | null => {
  const secret = process.env.LOCAL_DEVICE_PROVISIONING_SECRET;
  if (!secret) return null;
  if (Buffer.byteLength(secret, "utf8") < 32) {
    throw new AuthError(
      "AUTH_CONFIGURATION_INVALID",
      "LOCAL_DEVICE_PROVISIONING_SECRET must be at least 32 bytes.",
      503
    );
  }
  return secret;
};

const readBase64Setting = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    throw new AuthError(
      "AUTH_CONFIGURATION_MISSING",
      `${name} is required.`,
      503
    );
  }
  return Buffer.from(value, "base64").toString("utf8");
};

const cloudApi = (): string => {
  const configured = process.env.CLOUD_API_URL?.trim();
  if (!configured) {
    throw new AuthError(
      "CLOUD_UNAVAILABLE",
      "Cloud authorization is not configured.",
      503
    );
  }
  const url = new URL(configured);
  const loopback = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new AuthError(
      "CLOUD_UNAVAILABLE",
      "Cloud API must use HTTPS or a loopback development URL.",
      503
    );
  }
  return `${url.origin}${url.pathname.replace(/\/$/, "")}`;
};

export const validateAuthConfig = (): void => {
  localJwtSecret();
  getDeviceProvisioningSecret();
  const publicKey = createPublicKey(
    readBase64Setting("CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64")
  );
  if (
    publicKey.asymmetricKeyType !== "rsa" ||
    Number(publicKey.asymmetricKeyDetails?.modulusLength) < 2048
  ) {
    throw new AuthError(
      "AUTH_CONFIGURATION_INVALID",
      "Cloud authorization key must be RSA-2048 or stronger.",
      503
    );
  }
  argon2Options();
};

export const hashPassword = (password: string): Promise<string> =>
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

const getInstallation = async (): Promise<InstallationIdentity> => {
  const row = await prisma.localInstallation.findUnique({
    where: { id: 1 },
  });
  if (!row?.installationId) {
    throw new AuthError(
      "INSTALLATION_NOT_CONFIGURED",
      "This Local installation has not synchronized with Cloud yet.",
      503
    );
  }
  return {
    installationId: row.installationId,
    deviceId: row.deviceId ?? row.installationId,
  };
};

const deviceEncryptionKey = (): Buffer =>
  Buffer.from(
    hkdfSync(
      "sha256",
      Buffer.from(localJwtSecret(), "utf8"),
      Buffer.from("api-relay-local-installation", "utf8"),
      Buffer.from("device-private-key", "utf8"),
      32
    )
  );

const encryptDevicePrivateKey = (privateKey: string): Buffer => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deviceEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(privateKey, "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
};

const decryptDevicePrivateKey = (ciphertext: Uint8Array): string => {
  try {
    const data = Buffer.from(ciphertext);
    if (data.length < 29) throw new Error("Invalid encrypted device key.");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      deviceEncryptionKey(),
      data.subarray(0, 12)
    );
    decipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([
      decipher.update(data.subarray(28)),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new AuthError(
      "DEVICE_CREDENTIAL_INVALID",
      "The Local device credential cannot be decrypted. Re-enrollment is required.",
      503
    );
  }
};

export const isDeviceEnrolled = async (): Promise<boolean> => {
  const installation = await prisma.localInstallation.findUnique({
    where: { id: 1 },
    select: {
      installationId: true,
      deviceId: true,
      enrollmentStatus: true,
      devicePrivateKeyCiphertext: true,
    },
  });
  return Boolean(
    installation?.installationId &&
      installation.deviceId &&
      installation.enrollmentStatus === "active" &&
      installation.devicePrivateKeyCiphertext
  );
};

export const getInstallationEnrollmentStatus = async () => ({
  enrolled: await isDeviceEnrolled(),
  automaticProvisioningEnabled: Boolean(getDeviceProvisioningSecret()),
});

export const createCloudDeviceAuthorization = async (): Promise<string> => {
  const installation = await prisma.localInstallation.findUnique({
    where: { id: 1 },
    select: {
      installationId: true,
      deviceId: true,
      enrollmentStatus: true,
      devicePrivateKeyCiphertext: true,
    },
  });
  if (
    !installation?.installationId ||
    !installation.deviceId ||
    installation.enrollmentStatus !== "active" ||
    !installation.devicePrivateKeyCiphertext
  ) {
    throw new AuthError(
      "DEVICE_NOT_ENROLLED",
      "This Local installation must be enrolled with Cloud before it can synchronize.",
      503
    );
  }
  return `Bearer ${jwt.sign(
    {
      installationId: installation.installationId,
      deviceId: installation.deviceId,
    },
    decryptDevicePrivateKey(installation.devicePrivateKeyCiphertext),
    {
      algorithm: "RS256",
      subject: installation.deviceId,
      issuer: `api-relay-local-device:${installation.deviceId}`,
      audience: "api-relay-cloud-device",
      expiresIn: "60s",
      jwtid: randomUUID(),
    }
  )}`;
};

export const enrollDevice = async (
  enrollmentCode: string,
  force = false
): Promise<void> => {
  if (!/^[A-Za-z0-9_-]{40,128}$/.test(enrollmentCode)) {
    throw new AuthError(
      "INVALID_ENROLLMENT_CODE",
      "A valid Cloud device enrollment code is required.",
      400
    );
  }

  if (!force && (await isDeviceEnrolled())) {
    await synchronizeAuthorization();
    return;
  }

  const installation = await getOrCreatePendingDeviceEnrollment();
  let response: Response;
  try {
    response = await fetch(`${cloudApi()}/api/auth/devices/claim`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        enrollmentCode,
        requestId: installation.pendingEnrollmentRequestId,
        publicKey: installation.pendingDevicePublicKey,
        label: "Local installation",
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new AuthError(
      "CLOUD_UNAVAILABLE",
      "Cloud device enrollment is unavailable.",
      503
    );
  }
  const payload: unknown = await response.json().catch(() => null);
  const data =
    payload && typeof payload === "object" && "data" in payload
      ? payload.data
      : null;
  if (
    !response.ok ||
    !payload ||
    typeof payload !== "object" ||
    !("status" in payload) ||
    payload.status !== "success" ||
    !data ||
    typeof data !== "object" ||
    !("installationId" in data) ||
    typeof data.installationId !== "string" ||
    !("deviceId" in data) ||
    typeof data.deviceId !== "string"
  ) {
    const errorCode =
      payload && typeof payload === "object" && "code" in payload &&
      typeof payload.code === "string"
        ? payload.code
        : "CLOUD_REJECTED";
    throw new AuthError(
      errorCode,
      "Cloud rejected the device enrollment code.",
      response.status >= 400 && response.status < 500 ? response.status : 503
    );
  }
  await saveEnrolledDevice(
    installation,
    data.installationId,
    data.deviceId
  );
  await synchronizeAuthorization();
};

const getOrCreatePendingDeviceEnrollment = async () => {
  let installation = await prisma.localInstallation.findUnique({
    where: { id: 1 },
  });
  if (!installation) {
    throw new AuthError(
      "INSTALLATION_NOT_CONFIGURED",
      "The Local installation record is unavailable.",
      503
    );
  }
  if (
    !installation.pendingEnrollmentRequestId ||
    !installation.pendingDevicePrivateKeyCiphertext ||
    !installation.pendingDevicePublicKey
  ) {
    const pair = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    installation = await prisma.localInstallation.update({
      where: { id: 1 },
      data: {
        enrollmentStatus: "pending",
        pendingEnrollmentRequestId: randomUUID(),
        pendingDevicePrivateKeyCiphertext: Uint8Array.from(
          encryptDevicePrivateKey(pair.privateKey)
        ),
        pendingDevicePublicKey: pair.publicKey,
      },
    });
  }
  return installation;
};

const saveEnrolledDevice = async (
  installation: NonNullable<
    Awaited<ReturnType<typeof prisma.localInstallation.findUnique>>
  >,
  installationId: string,
  deviceId: string
): Promise<void> => {
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(installationId) || !uuidPattern.test(deviceId)) {
    throw new AuthError(
      "CLOUD_ASSERTION_INVALID",
      "Cloud returned an invalid device identity.",
      502
    );
  }
  await prisma.localInstallation.update({
    where: { id: 1 },
    data: {
      installationId,
      deviceId,
      enrollmentStatus: "active",
      enrolledAt: new Date(),
      enrollmentRequestId: installation.pendingEnrollmentRequestId,
      devicePrivateKeyCiphertext:
        installation.pendingDevicePrivateKeyCiphertext,
      pendingEnrollmentRequestId: null,
      pendingDevicePrivateKeyCiphertext: null,
      pendingDevicePublicKey: null,
    },
  });
};

const automaticallyEnrollDevice = async (): Promise<void> => {
  const secret = getDeviceProvisioningSecret();
  if (!secret) return;
  const installation = await getOrCreatePendingDeviceEnrollment();
  let response: Response;
  try {
    response = await fetch(`${cloudApi()}/api/auth/devices/provision`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-local-device-provisioning-secret": secret,
      },
      body: JSON.stringify({
        requestId: installation.pendingEnrollmentRequestId,
        publicKey: installation.pendingDevicePublicKey,
        label: "Local installation",
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new AuthError(
      "CLOUD_UNAVAILABLE",
      "Automatic Cloud device provisioning is unavailable.",
      503
    );
  }
  const payload: unknown = await response.json().catch(() => null);
  const data =
    payload && typeof payload === "object" && "data" in payload
      ? payload.data
      : null;
  if (
    !response.ok ||
    !payload ||
    typeof payload !== "object" ||
    !("status" in payload) ||
    payload.status !== "success" ||
    !data ||
    typeof data !== "object" ||
    !("installationId" in data) ||
    typeof data.installationId !== "string" ||
    !("deviceId" in data) ||
    typeof data.deviceId !== "string"
  ) {
    const errorCode =
      payload && typeof payload === "object" && "code" in payload &&
      typeof payload.code === "string"
        ? payload.code
        : "CLOUD_REJECTED";
    throw new AuthError(
      errorCode,
      "Cloud rejected automatic device provisioning.",
      response.status >= 400 && response.status < 500 ? response.status : 503
    );
  }
  await saveEnrolledDevice(
    installation,
    data.installationId,
    data.deviceId
  );
};

const cloudRequest = async <T>(path: string, body: unknown): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(`${cloudApi()}/api${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: await createCloudDeviceAuthorization(),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new AuthError(
      "CLOUD_UNAVAILABLE",
      "Cloud authorization is unavailable.",
      503
    );
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !payload || typeof payload !== "object") {
    throw new AuthError(
      "CLOUD_REJECTED",
      "Cloud rejected the authorization request.",
      401
    );
  }
  const envelope = payload as { status?: string; data?: T };
  if (envelope.status !== "success" || envelope.data === undefined) {
    throw new AuthError(
      "CLOUD_REJECTED",
      "Cloud rejected the authorization request.",
      401
    );
  }
  return envelope.data;
};

const verifyCloudToken = (
  token: string,
  audience: string
): JwtPayload & Record<string, unknown> => {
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
      throw new Error("Invalid token.");
    }
    return verified as JwtPayload & Record<string, unknown>;
  } catch {
    throw new AuthError(
      "CLOUD_ASSERTION_INVALID",
      "Cloud authorization assertion is invalid.",
      401
    );
  }
};

const recordServerClock = async (): Promise<boolean> =>
  prisma.$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM local_authorization_state WHERE id = 1 FOR UPDATE
    `;
    const state = await tx.localAuthorizationState.findUnique({
      where: { id: 1 },
    });
    if (!state) return true;
    const now = new Date();
    const rollback =
      state.clockRollbackDetected ||
      (state.lastServerTimeAt !== null &&
        now.getTime() <
          state.lastServerTimeAt.getTime() - CLOCK_SKEW_MS);
    const lastServerTimeAt =
      state.lastServerTimeAt && state.lastServerTimeAt > now
        ? state.lastServerTimeAt
        : now;
    await tx.localAuthorizationState.update({
      where: { id: 1 },
      data: {
        clockRollbackDetected: rollback,
        lastServerTimeAt,
        updatedAt: now,
      },
    });
    return rollback;
  });

export const authenticateUser = async (email: string, password: string) => {
  const now = new Date();
  if (await recordServerClock()) {
    throw new AuthError(
      "CLOCK_ROLLBACK_DETECTED",
      "Local clock changed unexpectedly; authorization sync is required.",
      403
    );
  }
  let authState = await prisma.localAuthorizationState.findUnique({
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
    await synchronizeAuthorization();
    authState = await prisma.localAuthorizationState.findUnique({
      where: { id: 1 },
      select: {
        offlineLeaseExpiresAt: true,
        clockRollbackDetected: true,
      },
    });
  }
  const installation = await getInstallation();
  if (
    !authState ||
    authState.clockRollbackDetected ||
    !authState.offlineLeaseExpiresAt ||
    now >= authState.offlineLeaseExpiresAt
  ) {
    if (!(await isDeviceEnrolled())) {
      throw new AuthError(
        "DEVICE_NOT_ENROLLED",
        "This Local device is not connected to Cloud authorization.",
        403
      );
    }
    throw new AuthError(
      "OFFLINE_LEASE_EXPIRED",
      "Local authorization has expired. Connect to Cloud before signing in.",
      403
    );
  }
  const row = await prisma.appUser.findFirst({
    where: {
      email: { equals: email.trim(), mode: "insensitive" },
      role: "employee",
      isActive: true,
      credentials: { isNot: null },
      authorization: { is: { isActive: true, role: "employee" } },
    },
    select: {
      id: true,
      globalUserId: true,
      name: true,
      email: true,
      role: true,
      authEpoch: true,
      sessionEpoch: true,
      credentials: { select: { passwordVerifier: true } },
      authorization: {
        select: {
          authEpoch: true,
          permissions: true,
          validFrom: true,
          offlineValidUntil: true,
          isActive: true,
          role: true,
        },
      },
    },
  });
  const authorization = row?.authorization;
  if (
    !row ||
    !row.globalUserId ||
    !row.credentials ||
    !authorization ||
    authorization.role !== "employee" ||
    !authorization.isActive ||
    authorization.authEpoch !== row.authEpoch ||
    authorization.validFrom > now ||
    authorization.offlineValidUntil <= now ||
    !(await verifyPassword(password, row.credentials.passwordVerifier))
  ) {
    throw new AuthError(
      "INVALID_CREDENTIALS",
      "Email or password is incorrect.",
      401
    );
  }
  const permissions = Array.isArray(authorization.permissions)
    ? authorization.permissions.filter(
        (permission): permission is string =>
          typeof permission === "string"
      )
    : [];
  const user: AuthUser = {
    id: String(row.id),
    globalUserId: row.globalUserId,
    name: row.name,
    email: row.email,
    role: "employee",
    isActive: true,
    installationId: installation.installationId,
    deviceId: installation.deviceId,
    permissions,
  };
  const token = jwt.sign(
    {
      globalUserId: user.globalUserId,
      installationId: user.installationId,
      deviceId: user.deviceId,
      role: "employee",
      name: user.name,
      email: user.email,
      permissions,
      authEpoch: Number(row.authEpoch),
      sessionEpoch: Number(row.sessionEpoch),
    },
    localJwtSecret(),
    {
      algorithm: "HS256",
      subject: user.id,
      issuer: LOCAL_ISSUER,
      audience: LOCAL_AUDIENCE,
      expiresIn: "30d",
    }
  );
  return { user, token, sessionMaxAge: 30 * 24 * 60 * 60 * 1000 };
};

export const getAuthenticatedUser = async (principal: LocalPrincipal) => {
  const installation = await getInstallation();
  if (
    installation.installationId !== principal.installationId ||
    installation.deviceId !== principal.deviceId
  ) {
    throw new AuthError(
      "UNAUTHORIZED",
      "Local session is bound to another installation.",
      401
    );
  }
  const user = await prisma.appUser.findFirst({
    where: {
      id: BigInt(principal.userId),
      globalUserId: principal.globalUserId,
      role: "employee",
      isActive: true,
    },
  });
  if (!user) {
    throw new AuthError(
      "UNAUTHORIZED",
      "Local user is no longer available.",
      401
    );
  }
  return {
    id: String(user.id),
    globalUserId: user.globalUserId!,
    name: user.name,
    email: user.email,
    role: "employee" as const,
    isActive: user.isActive,
    installationId: principal.installationId,
    deviceId: principal.deviceId,
    permissions: principal.permissions,
  };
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
    ACTIVATION_AUDIENCE
  );
  const now = Date.now();
  const authorizedAt = Date.parse(String(claims.cloudAuthorizedAt));
  const validUntil = Date.parse(String(claims.offlineValidUntil));
  if (
    typeof claims.activationId !== "string" ||
    claims.requestId !== requestId ||
    typeof claims.globalUserId !== "string" ||
    typeof claims.installationId !== "string" ||
    claims.role !== "employee" ||
    claims.active !== true ||
    !Array.isArray(claims.permissions) ||
    !Number.isFinite(authorizedAt) ||
    !Number.isFinite(validUntil) ||
    validUntil <= now ||
    validUntil - authorizedAt > OFFLINE_LEASE_MS + CLOCK_SKEW_MS
  ) {
    throw new AuthError(
      "CLOUD_ASSERTION_INVALID",
      "Cloud activation assertion is invalid.",
      401
    );
  }
  const verifier = await hashPassword(password);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM local_installation WHERE id = 1 FOR UPDATE
    `;
    const installation = await tx.localInstallation.findUnique({
      where: { id: 1 },
    });
    if (
      !installation ||
      installation.installationId !== claims.installationId
    ) {
      throw new AuthError(
        "INSTALLATION_MISMATCH",
        "Activation is not assigned to this Local installation.",
        403
      );
    }
    await tx.$queryRaw<Array<{ activation_id: string }>>`
      SELECT activation_id FROM local_activation_records
      WHERE activation_id = ${String(claims.activationId)} FOR UPDATE
    `;
    const used = await tx.localActivationRecord.findUnique({
      where: { activationId: String(claims.activationId) },
    });
    if (used) {
      if (
        used.requestId === requestId &&
        used.globalUserId === String(claims.globalUserId)
      ) {
        return {
          activated: true,
          globalUserId: String(claims.globalUserId),
        };
      }
      throw new AuthError(
        "ACTIVATION_ALREADY_USED",
        "Activation credential has already been used.",
        409
      );
    }
    const user = await tx.appUser.upsert({
      where: { globalUserId: String(claims.globalUserId) },
      create: {
        name: String(claims.name),
        email: String(claims.email),
        passwordHash: PASSWORD_SENTINEL,
        role: "employee",
        isActive: true,
        globalUserId: String(claims.globalUserId),
        cloudRevision: BigInt(Number(claims.revision)),
        authEpoch: BigInt(Number(claims.authEpoch)),
      },
      update: {
        name: String(claims.name),
        email: String(claims.email),
        role: "employee",
        isActive: true,
        cloudRevision: BigInt(Number(claims.revision)),
        authEpoch: BigInt(Number(claims.authEpoch)),
      },
      select: { id: true },
    });
    await tx.$queryRaw<Array<{ app_user_id: bigint }>>`
      SELECT app_user_id FROM local_user_credentials
      WHERE app_user_id = ${user.id} FOR UPDATE
    `;
    const existing = await tx.localUserCredential.findUnique({
      where: { appUserId: user.id },
    });
    const credentialVersion = BigInt(
      existing ? Number(existing.credentialVersion) + 1 : 1
    );
    await tx.localActivationRecord.create({
      data: {
        activationId: String(claims.activationId),
        requestId,
        globalUserId: String(claims.globalUserId),
      },
    });
    await tx.localUserCredential.upsert({
      where: { appUserId: user.id },
      create: {
        appUserId: user.id,
        passwordVerifier: verifier,
        credentialVersion,
      },
      update: {
        passwordVerifier: verifier,
        credentialVersion,
        changedAt: new Date(),
      },
    });
    await tx.localUserAuthorization.upsert({
      where: { globalUserId: String(claims.globalUserId) },
      create: {
        globalUserId: String(claims.globalUserId),
        role: "employee",
        permissions: claims.permissions as Prisma.InputJsonValue,
        revision: BigInt(Number(claims.revision)),
        authEpoch: BigInt(Number(claims.authEpoch)),
        validFrom: new Date(authorizedAt),
        offlineValidUntil: new Date(validUntil),
        signedPayload: Uint8Array.from(Buffer.from(cloudResult.grantToken)),
        isActive: true,
      },
      update: {
        role: "employee",
        permissions: claims.permissions as Prisma.InputJsonValue,
        revision: BigInt(Number(claims.revision)),
        authEpoch: BigInt(Number(claims.authEpoch)),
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
        eventType: existing
          ? "password_reset_applied"
          : "activation_completed",
        credentialVersion,
      },
    });
    return {
      activated: true,
      globalUserId: String(claims.globalUserId),
    };
  });
};

export const changePassword = async (
  principal: LocalPrincipal,
  currentPassword: string,
  newPassword: string
) => {
  return prisma.$transaction(async (tx) => {
    const userId = BigInt(principal.userId);
    await tx.$queryRaw<Array<{ app_user_id: bigint }>>`
      SELECT c.app_user_id
      FROM app_users u
      JOIN local_user_credentials c ON c.app_user_id = u.id
      WHERE u.id = ${userId}
        AND u.global_user_id = ${principal.globalUserId}
        AND u.is_active = TRUE
      FOR UPDATE OF c
    `;
    const user = await tx.appUser.findFirst({
      where: {
        id: userId,
        globalUserId: principal.globalUserId,
        isActive: true,
        role: "employee",
      },
      select: {
        id: true,
        credentials: {
          select: { passwordVerifier: true, credentialVersion: true },
        },
      },
    });
    if (
      !user ||
      !user.credentials ||
      !(await verifyPassword(
        currentPassword,
        user.credentials.passwordVerifier
      ))
    ) {
      throw new AuthError(
        "INVALID_CREDENTIALS",
        "Current password is incorrect.",
        401
      );
    }
    const verifier = await hashPassword(newPassword);
    const version =
      Number(user.credentials.credentialVersion) + 1;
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
    const payload = jwt.verify(token, localJwtSecret(), {
      algorithms: ["HS256"],
      issuer: LOCAL_ISSUER,
      audience: LOCAL_AUDIENCE,
      clockTolerance: 30,
    });
    if (!payload || typeof payload === "string") throw new Error();
    const claims = payload as JwtPayload & {
      globalUserId?: string;
      installationId?: string;
      deviceId?: string;
      role?: string;
      permissions?: unknown;
      sessionEpoch?: number;
      authEpoch?: number;
    };
    if (
      !claims.sub ||
      !claims.globalUserId ||
      !claims.installationId ||
      !claims.deviceId ||
      claims.role !== "employee" ||
      !Array.isArray(claims.permissions) ||
      typeof claims.sessionEpoch !== "number" ||
      typeof claims.authEpoch !== "number"
    ) {
      throw new Error();
    }
    return {
      userId: claims.sub,
      globalUserId: claims.globalUserId,
      name: String(claims.name || ""),
      email: String(claims.email || ""),
      role: "employee",
      installationId: claims.installationId,
      deviceId: claims.deviceId,
      permissions: claims.permissions.filter(
        (permission): permission is string =>
          typeof permission === "string"
      ),
      authEpoch: claims.authEpoch,
      sessionEpoch: claims.sessionEpoch,
    };
  } catch {
    throw new AuthError(
      "UNAUTHORIZED",
      "A valid Local session is required.",
      401
    );
  }
};

export const authorizeLocalAction = async (
  principal: LocalPrincipal,
  permission: string,
  allowSafeStop = false
): Promise<boolean> => {
  const installation = await getInstallation();
  if (
    installation.installationId !== principal.installationId ||
    installation.deviceId !== principal.deviceId
  ) {
    return false;
  }
  const [user, authState] = await Promise.all([
    prisma.appUser.findFirst({
      where: {
        id: BigInt(principal.userId),
        globalUserId: principal.globalUserId,
        role: "employee",
      },
      select: {
        isActive: true,
        authEpoch: true,
        sessionEpoch: true,
        authorization: {
          select: {
            role: true,
            permissions: true,
            authEpoch: true,
            validFrom: true,
            offlineValidUntil: true,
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
  const clockRollback = await recordServerClock();
  const authorization = user?.authorization;
  const now = new Date();
  const leaseValid =
    authState?.offlineLeaseExpiresAt &&
    now < authState.offlineLeaseExpiresAt &&
    !authState.clockRollbackDetected &&
    !clockRollback;
  if (allowSafeStop) {
    return Boolean(user && authState);
  }
  return Boolean(
    user?.isActive &&
      authorization?.isActive &&
      authorization.role === "employee" &&
      Number(user.authEpoch) === principal.authEpoch &&
      Number(user.sessionEpoch) === principal.sessionEpoch &&
      Number(authorization.authEpoch) === principal.authEpoch &&
      authorization.validFrom <= now &&
      authorization.offlineValidUntil > now &&
      leaseValid &&
      Array.isArray(authorization.permissions) &&
      authorization.permissions.some(
        (currentPermission) =>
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
        installationId: true,
        deviceId: true,
      },
    }),
    prisma.appUser.findFirst({
      where: {
        id: BigInt(principal.userId),
        globalUserId: principal.globalUserId,
        role: "employee",
      },
      select: { sessionEpoch: true },
    }),
  ]);
  return Boolean(
    installation &&
      installation.installationId === principal.installationId &&
      (installation.deviceId ?? installation.installationId) === principal.deviceId &&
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
      role: "employee",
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
      role: "employee",
    },
    data: { sessionEpoch: { increment: 1n } },
  });
};

export const getAuthorizationStatus = async (
  _principal: LocalPrincipal
) => {
  const state = await prisma.localAuthorizationState.findUnique({
    where: { id: 1 },
  });
  const expiresAt = state?.offlineLeaseExpiresAt ?? null;
  return {
    lastCloudAuthorizedAt: state?.lastCloudAuthorizedAt ?? null,
    offlineLeaseExpiresAt: expiresAt,
    authorizationValid: Boolean(
      expiresAt &&
        new Date() < expiresAt &&
        !state?.clockRollbackDetected
    ),
    policyVersion: Number(state?.policyVersion ?? 0),
    clockRollbackDetected: state?.clockRollbackDetected ?? false,
  };
};

export const synchronizeAuthorization = async (): Promise<void> => {
  if (!(await isDeviceEnrolled())) {
    await automaticallyEnrollDevice();
    if (!(await isDeviceEnrolled())) return;
  }
  let response: Response;
  try {
    response = await fetch(`${cloudApi()}/api/auth/authorization-sync`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: await createCloudDeviceAuthorization(),
      },
      body: "{}",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new AuthError(
      "CLOUD_UNAVAILABLE",
      "Cloud authorization is unavailable.",
      503
    );
  }
  const payload: unknown = await response.json().catch(() => null);
  const cloudErrorCode =
    payload &&
    typeof payload === "object" &&
    "code" in payload &&
    typeof payload.code === "string" &&
    /^[A-Z][A-Z0-9_]{0,63}$/.test(payload.code)
      ? payload.code
      : "CLOUD_REJECTED";
  if (!response.ok || !payload || typeof payload !== "object") {
    throw new AuthError(
      cloudErrorCode,
      "Cloud authorization sync failed.",
      503
    );
  }
  const envelope = payload as {
    status?: string;
    data?: { signedSnapshot?: string };
  };
  if (
    envelope.status !== "success" ||
    !envelope.data?.signedSnapshot
  ) {
    throw new AuthError(
      cloudErrorCode,
      "Cloud authorization sync failed.",
      503
    );
  }
  const snapshot = verifyCloudToken(
    envelope.data.signedSnapshot,
    CLOUD_AUTH_SNAPSHOT_AUDIENCE
  );
  if (
    typeof snapshot.installationId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      snapshot.installationId
    ) ||
    typeof snapshot.cloudAuthorizedAt !== "string" ||
    typeof snapshot.policyVersion !== "number" ||
    !Array.isArray(snapshot.users)
  ) {
    throw new AuthError(
      "CLOUD_ASSERTION_INVALID",
      "Cloud authorization snapshot is invalid.",
      401
    );
  }
  const authorizedAt = Date.parse(snapshot.cloudAuthorizedAt);
  if (
    !Number.isFinite(authorizedAt) ||
    Math.abs(Date.now() - authorizedAt) > CLOCK_SKEW_MS
  ) {
    throw new AuthError(
      "CLOUD_ASSERTION_INVALID",
      "Cloud authorization timestamp is invalid.",
      401
    );
  }
  await prisma.$transaction(async (tx) => {
    const installation = await tx.localInstallation.findUnique({
      where: { id: 1 },
      select: { installationId: true, deviceId: true },
    });
    if (
      !installation ||
      (installation.installationId &&
        installation.installationId !== snapshot.installationId)
    ) {
      throw new AuthError(
        "INSTALLATION_MISMATCH",
        "Cloud authorization belongs to another Local installation.",
        403
      );
    }
    await tx.localInstallation.update({
      where: { id: 1 },
      data: {
        installationId: snapshot.installationId,
        deviceId: installation.deviceId ?? snapshot.installationId,
        enrollmentStatus: "active",
      },
    });
    for (const candidate of snapshot.users as unknown[]) {
      if (
        !candidate ||
        typeof candidate !== "object" ||
        !("globalUserId" in candidate)
      ) {
        throw new AuthError(
          "CLOUD_ASSERTION_INVALID",
          "Cloud authorization user is invalid.",
          401
        );
      }
      const user = candidate as {
        globalUserId: unknown;
        name: unknown;
        email: unknown;
        role: unknown;
        active: unknown;
        activated: unknown;
        initialPasswordVerifier?: unknown;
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
        user.role !== "employee" ||
        typeof user.active !== "boolean" ||
        typeof user.activated !== "boolean" ||
        (user.initialPasswordVerifier !== undefined &&
          user.initialPasswordVerifier !== null &&
          (typeof user.initialPasswordVerifier !== "string" ||
            !user.initialPasswordVerifier.startsWith("$argon2id$"))) ||
        typeof user.authEpoch !== "number" ||
        typeof user.revision !== "number" ||
        !Array.isArray(user.permissions) ||
        typeof user.validFrom !== "string" ||
        typeof user.offlineValidUntil !== "string"
      ) {
        throw new AuthError(
          "CLOUD_ASSERTION_INVALID",
          "Cloud authorization user is invalid.",
          401
        );
      }
      const validFrom = Date.parse(user.validFrom);
      const validUntil = Date.parse(user.offlineValidUntil);
      if (
        !Number.isFinite(validFrom) ||
        !Number.isFinite(validUntil) ||
        validUntil - authorizedAt > OFFLINE_LEASE_MS + CLOCK_SKEW_MS
      ) {
        throw new AuthError(
          "CLOUD_ASSERTION_INVALID",
          "Cloud authorization lease is invalid.",
          401
        );
      }
      const appUser = await tx.appUser.upsert({
        where: { globalUserId: user.globalUserId },
        create: {
          name: user.name,
          email: user.email,
          passwordHash: PASSWORD_SENTINEL,
          role: "employee",
          isActive: user.active && user.activated,
          globalUserId: user.globalUserId,
          cloudRevision: BigInt(user.revision),
          authEpoch: BigInt(user.authEpoch),
        },
        update: {
          name: user.name,
          email: user.email,
          role: "employee",
          isActive: user.active && user.activated,
          cloudRevision: BigInt(user.revision),
          authEpoch: BigInt(user.authEpoch),
        },
        select: { id: true },
      });
      if (typeof user.initialPasswordVerifier === "string") {
        await tx.localUserCredential.upsert({
          where: { appUserId: appUser.id },
          create: {
            appUserId: appUser.id,
            passwordVerifier: user.initialPasswordVerifier,
            credentialVersion: 1n,
          },
          update: {},
        });
      }
      await tx.localUserAuthorization.upsert({
        where: { globalUserId: user.globalUserId },
        create: {
          globalUserId: user.globalUserId,
          role: "employee",
          permissions: user.permissions as Prisma.InputJsonValue,
          revision: BigInt(user.revision),
          authEpoch: BigInt(user.authEpoch),
          validFrom: new Date(validFrom),
          offlineValidUntil: new Date(validUntil),
          signedPayload: Uint8Array.from(
            Buffer.from(envelope.data!.signedSnapshot!)
          ),
          isActive: user.active,
        },
        update: {
          role: "employee",
          permissions: user.permissions as Prisma.InputJsonValue,
          revision: BigInt(user.revision),
          authEpoch: BigInt(user.authEpoch),
          validFrom: new Date(validFrom),
          offlineValidUntil: new Date(validUntil),
          signedPayload: Uint8Array.from(
            Buffer.from(envelope.data!.signedSnapshot!)
          ),
          isActive: user.active,
        },
      });
      if (!user.active) {
        await tx.localAuthAuditLog.create({
          data: {
            id: randomUUID(),
            appUserId: appUser.id,
            eventType: "authorization_revoked",
            metadata: { source: "cloud-sync" },
          },
        });
      }
    }
    await tx.localAuthorizationState.updateMany({
      where: { id: 1 },
      data: {
        lastCloudAuthorizedAt: new Date(authorizedAt),
        offlineLeaseExpiresAt: new Date(
          authorizedAt + OFFLINE_LEASE_MS
        ),
        policyVersion: BigInt(snapshot.policyVersion),
        clockRollbackDetected: false,
        lastServerTimeAt: new Date(),
        updatedAt: new Date(),
      },
    });
  });
};

export const startAuthorizationSync = (): NodeJS.Timeout => {
  const synchronize = () => {
    void synchronizeAuthorization().catch((error: unknown) => {
      const code =
        error instanceof AuthError
          ? error.code
          : "AUTHORIZATION_SYNC_FAILED";
      console.warn(`[Authorization] Cloud sync failed (${code}).`);
    });
  };
  const timer = setInterval(synchronize, 5 * 60 * 1000);
  synchronize();
  return timer;
};
