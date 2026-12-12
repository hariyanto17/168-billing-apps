import argon2 from "argon2";
import bcrypt from "bcryptjs";
import {
  createHmac,
  createHash,
  createPrivateKey,
  createPublicKey,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "crypto";
import jwt, { JwtPayload } from "jsonwebtoken";
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";

const CLOUD_ISSUER = "api-relay-cloud";
const CLOUD_AUDIENCE = "cloud-fe";
const CLOUD_AUTH_ISSUER = "api-relay-cloud-auth";
const ACTIVATION_AUDIENCE = "local-auth-activation";
const OFFLINE_LEASE_MS = 24 * 60 * 60 * 1000;
const USER_PERMISSIONS = new Set([
  "relay:control",
  "table:transfer",
  "transaction:resolve",
  "users:manage",
  "pricing:manage",
  "reports:read",
]);
const DEFAULT_EMPLOYEE_PERMISSIONS = [
  "relay:control",
  "table:transfer",
  "transaction:resolve",
];

export type UserRole = "admin" | "employee";

export interface CloudPrincipal {
  id: string;
  globalUserId: string | null;
  name: string;
  email: string;
  role: UserRole;
  authEpoch: number;
  isActive: boolean;
}

interface SessionUser {
  id: bigint;
  globalUserId: string | null;
  name: string;
  email: string;
  passwordHash: string | null;
  role: UserRole;
  isActive: boolean;
  authEpoch: bigint;
  sessionEpoch: bigint;
}

type AuthClient = Prisma.TransactionClient | typeof prisma;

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
    throw new AuthError(
      "AUTH_CONFIGURATION_MISSING",
      "JWT_SECRET must be at least 32 bytes.",
      503
    );
  }
  return secret;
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
  getDeviceProvisioningSecret();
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

const verifyPassword = (
  password: string,
  passwordHash: string
): Promise<boolean> => {
  if (passwordHash.startsWith("$argon2id$")) {
    return argon2.verify(passwordHash, password);
  }
  if (/^\$2[aby]\$/.test(passwordHash)) {
    return bcrypt.compare(password, passwordHash);
  }
  return Promise.resolve(false);
};

const issueCloudSession = (user: SessionUser): string =>
  jwt.sign(
    {
      globalUserId: user.globalUserId,
      role: user.role,
      authEpoch: Number(user.authEpoch),
      sessionEpoch: Number(user.sessionEpoch),
    },
    getSessionSecret(),
    {
      algorithm: "HS256",
      subject: user.id.toString(),
      issuer: CLOUD_ISSUER,
      audience: CLOUD_AUDIENCE,
      expiresIn: "12h",
    }
  );

export const authenticateUser = async (email: string, password: string) => {
  const user = await prisma.appUser.findFirst({
    where: { email: { equals: email.trim(), mode: "insensitive" } },
    select: {
      id: true,
      globalUserId: true,
      name: true,
      email: true,
      passwordHash: true,
      role: true,
      isActive: true,
      authEpoch: true,
      sessionEpoch: true,
    },
  });
  if (
    !user ||
    !user.isActive ||
    user.role !== "admin" ||
    !user.passwordHash ||
    !(await verifyPassword(password, user.passwordHash))
  ) {
    return null;
  }
  return {
    token: issueCloudSession({ ...user, role: "admin" }),
    user: {
      id: user.id.toString(),
      globalUserId: user.globalUserId,
      name: user.name,
      email: user.email,
      role: "admin" as const,
      isActive: user.isActive,
    },
  };
};

export const changeCloudPassword = async (
  principal: CloudPrincipal,
  currentPassword: string,
  newPassword: string
): Promise<{ changed: true }> => {
  if (
    currentPassword.length > 128 ||
    newPassword.length < 6 ||
    newPassword.length > 128
  ) {
    throw new AuthError(
      "INVALID_PASSWORD",
      "Password saat ini atau password baru tidak valid.",
      400
    );
  }
  if (currentPassword === newPassword) {
    throw new AuthError(
      "PASSWORD_UNCHANGED",
      "Password baru harus berbeda dari password saat ini.",
      400
    );
  }

  return prisma.$transaction(async (tx) => {
    const user = await tx.appUser.findUnique({
      where: { id: BigInt(principal.id) },
      select: {
        id: true,
        role: true,
        isActive: true,
        passwordHash: true,
        globalUserId: true,
      },
    });
    if (
      !user ||
      user.role !== "admin" ||
      !user.isActive ||
      !user.passwordHash ||
      !(await verifyPassword(currentPassword, user.passwordHash))
    ) {
      throw new AuthError(
        "INVALID_CREDENTIALS",
        "Password saat ini tidak benar.",
        401
      );
    }

    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
    });
    await tx.appUser.update({
      where: { id: user.id },
      data: {
        passwordHash,
        authEpoch: { increment: 1n },
        sessionEpoch: { increment: 1n },
      },
    });
    await addAuditLog(tx, principal.id, user.globalUserId, "admin.password_changed", {});
    return { changed: true };
  });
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
    await prisma.appUser.updateMany({
      where: {
        id: BigInt(verified.sub),
        sessionEpoch: BigInt(verified.sessionEpoch),
      },
      data: { sessionEpoch: { increment: 1n } },
    });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return;
    throw error;
  }
};

const digest = (value: string): Uint8Array<ArrayBuffer> => {
  const source = createHash("sha256").update(value, "utf8").digest();
  const result = new Uint8Array(source.byteLength);
  result.set(source);
  return result;
};

const ensureInstallation = async (client: AuthClient) =>
  client.cloudInstallation.upsert({
    where: { id: 1 },
    create: {},
    update: {},
  });

const DEVICE_ENROLLMENT_TTL_MS = 15 * 60 * 1000;

export const issueDeviceEnrollmentCode = async () => {
  const code = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + DEVICE_ENROLLMENT_TTL_MS);
  await prisma.$transaction(async (tx) => {
    const installation =
      (await tx.cloudInstallation.findUnique({ where: { id: 1 } })) ??
      (await ensureInstallation(tx));
    await tx.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM cloud_installation WHERE id = 1 FOR UPDATE
    `;
    await tx.deviceEnrollment.updateMany({
      where: {
        installationId: installation.installationId,
        consumedAt: null,
      },
      data: { consumedAt: now },
    });
    await tx.deviceEnrollment.create({
      data: {
        id: randomUUID(),
        installationId: installation.installationId,
        codeDigest: createHash("sha256").update(code).digest(),
        expiresAt,
      },
    });
  });
  return {
    enrollmentCode: code,
    expiresAt: expiresAt.toISOString(),
    expiresInMinutes: DEVICE_ENROLLMENT_TTL_MS / 60_000,
  };
};

const validateDevicePublicKey = (pem: string): string => {
  try {
    const key = createPublicKey(pem);
    if (
      key.asymmetricKeyType !== "rsa" ||
      Number(key.asymmetricKeyDetails?.modulusLength) < 2048
    ) {
      throw new Error("Unsupported device key.");
    }
    return key.export({ type: "spki", format: "pem" }).toString();
  } catch {
    throw new AuthError(
      "INVALID_DEVICE_KEY",
      "A valid RSA-2048 device public key is required.",
      400
    );
  }
};

const activateDevice = async (
  tx: Prisma.TransactionClient,
  installation: { installationId: string; activeDeviceId: string | null },
  publicKey: string,
  label: string,
  now: Date
): Promise<{ installationId: string; deviceId: string }> => {
  await tx.deviceEnrollment.updateMany({
    where: { installationId: installation.installationId, consumedAt: null },
    data: { consumedAt: now },
  });
  if (installation.activeDeviceId) {
    await tx.installationDevice.updateMany({
      where: { id: installation.activeDeviceId, status: "active" },
      data: { status: "revoked" },
    });
    await tx.installationDeviceKey.updateMany({
      where: { deviceId: installation.activeDeviceId, status: "active" },
      data: { status: "revoked", revokedAt: now },
    });
  }
  const deviceId = randomUUID();
  await tx.installationDevice.create({
    data: {
      id: deviceId,
      installationId: installation.installationId,
      label: label.trim().slice(0, 100) || "Local installation",
      status: "active",
    },
  });
  await tx.installationDeviceKey.create({
    data: {
      id: randomUUID(),
      deviceId,
      publicKeyPem: publicKey,
      status: "active",
    },
  });
  await tx.cloudInstallation.update({
    where: { id: 1 },
    data: { status: "active", activeDeviceId: deviceId, lastSeenAt: now },
  });
  return { installationId: installation.installationId, deviceId };
};

export const claimDeviceEnrollment = async (
  code: string,
  requestId: string,
  publicKeyPem: string,
  label: string
) => {
  if (!/^[A-Za-z0-9_-]{40,128}$/.test(code)) {
    throw new AuthError("INVALID_ENROLLMENT_CODE", "Enrollment code is invalid.", 401);
  }
  const publicKey = validateDevicePublicKey(publicKeyPem);
  const publicKeyDigest = createHash("sha256").update(publicKey).digest();
  const codeDigest = createHash("sha256").update(code).digest();
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const enrollment = await tx.deviceEnrollment.findUnique({
      where: { codeDigest },
    });
    if (!enrollment) {
      throw new AuthError(
        "INVALID_ENROLLMENT_CODE",
        "Enrollment code is invalid or expired.",
        401
      );
    }
    await tx.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM cloud_installation WHERE id = 1 FOR UPDATE
    `;
    await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM device_enrollments WHERE id = ${enrollment.id} FOR UPDATE
    `;
    const lockedEnrollment = await tx.deviceEnrollment.findUnique({
      where: { id: enrollment.id },
    });
    if (!lockedEnrollment) {
      throw new AuthError("INVALID_ENROLLMENT_CODE", "Enrollment code is invalid.", 401);
    }

    if (lockedEnrollment.consumedAt) {
      if (
        lockedEnrollment.enrollmentRequestId === requestId &&
        lockedEnrollment.publicKeySha256 &&
        Buffer.from(lockedEnrollment.publicKeySha256).equals(publicKeyDigest) &&
        lockedEnrollment.deviceId
      ) {
        const device = await tx.installationDevice.findUnique({
          where: { id: lockedEnrollment.deviceId },
          select: { installationId: true, status: true },
        });
        const currentInstallation = await tx.cloudInstallation.findUnique({
          where: { id: 1 },
          select: { activeDeviceId: true },
        });
        if (
          device?.status === "active" &&
          currentInstallation?.activeDeviceId === lockedEnrollment.deviceId
        ) {
          return {
            installationId: device.installationId,
            deviceId: lockedEnrollment.deviceId,
          };
        }
      }
      throw new AuthError(
        "ENROLLMENT_CODE_USED",
        "Enrollment code has already been used.",
        409
      );
    }
    if (lockedEnrollment.expiresAt <= now) {
      throw new AuthError(
        "ENROLLMENT_CODE_EXPIRED",
        "Enrollment code has expired.",
        410
      );
    }

    const installation = await tx.cloudInstallation.findUnique({
      where: { id: 1 },
    });
    if (
      !installation ||
      installation.installationId !== lockedEnrollment.installationId
    ) {
      throw new AuthError(
        "INSTALLATION_MISMATCH",
        "Enrollment code belongs to a different Cloud installation.",
        403
      );
    }

    const result = await activateDevice(tx, installation, publicKey, label, now);
    await tx.deviceEnrollment.update({
      where: { id: lockedEnrollment.id },
      data: {
        consumedAt: now,
        enrollmentRequestId: requestId,
        deviceId: result.deviceId,
        publicKeySha256: publicKeyDigest,
      },
    });
    return result;
  });
};

export const provisionDeviceWithSecret = async (
  suppliedSecret: string,
  requestId: string,
  publicKeyPem: string,
  label: string
): Promise<{ installationId: string; deviceId: string }> => {
  const configuredSecret = getDeviceProvisioningSecret();
  if (!configuredSecret) {
    throw new AuthError(
      "DEVICE_PROVISIONING_DISABLED",
      "Automatic Local device provisioning is not configured.",
      503
    );
  }
  const expectedDigest = createHash("sha256").update(configuredSecret).digest();
  const suppliedDigest = createHash("sha256").update(suppliedSecret).digest();
  if (!timingSafeEqual(expectedDigest, suppliedDigest)) {
    throw new AuthError(
      "DEVICE_PROVISIONING_UNAUTHORIZED",
      "Local device provisioning is not authorized.",
      401
    );
  }
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      requestId
    )
  ) {
    throw new AuthError(
      "INVALID_DEVICE_ENROLLMENT",
      "A valid device request ID is required.",
      400
    );
  }

  const publicKey = validateDevicePublicKey(publicKeyPem);
  const publicKeyDigest = createHash("sha256").update(publicKey).digest();
  const codeDigest = createHmac("sha256", configuredSecret)
    .update(`local-device-provisioning:${requestId}`)
    .digest();
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    if (!(await tx.cloudInstallation.findUnique({ where: { id: 1 } }))) {
      await ensureInstallation(tx);
    }
    await tx.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM cloud_installation WHERE id = 1 FOR UPDATE
    `;
    const lockedInstallation = await tx.cloudInstallation.findUnique({
      where: { id: 1 },
    });
    if (!lockedInstallation) {
      throw new AuthError(
        "INSTALLATION_NOT_CONFIGURED",
        "Cloud installation is unavailable.",
        503
      );
    }

    const existingRequest = await tx.deviceEnrollment.findUnique({
      where: { enrollmentRequestId: requestId },
    });
    if (existingRequest) {
      const samePublicKey =
        existingRequest.publicKeySha256 &&
        Buffer.from(existingRequest.publicKeySha256).equals(publicKeyDigest);
      const existingDevice = existingRequest.deviceId
        ? await tx.installationDevice.findUnique({
            where: { id: existingRequest.deviceId },
            select: { installationId: true, status: true },
          })
        : null;
      if (
        samePublicKey &&
        existingDevice?.status === "active" &&
        lockedInstallation.activeDeviceId === existingRequest.deviceId
      ) {
        return {
          installationId: existingDevice.installationId,
          deviceId: existingRequest.deviceId!,
        };
      }
      throw new AuthError(
        "DEVICE_PROVISIONING_REQUEST_REUSED",
        "The device provisioning request cannot be reused.",
        409
      );
    }

    const result = await activateDevice(
      tx,
      lockedInstallation,
      publicKey,
      label,
      now
    );
    await tx.deviceEnrollment.create({
      data: {
        id: randomUUID(),
        installationId: result.installationId,
        codeDigest,
        expiresAt: new Date(now.getTime() + DEVICE_ENROLLMENT_TTL_MS),
        consumedAt: now,
        enrollmentRequestId: requestId,
        deviceId: result.deviceId,
        publicKeySha256: publicKeyDigest,
      },
    });
    return result;
  });
};

const validateNameEmail = (
  nameValue: unknown,
  emailValue: unknown
): { name: string; email: string } => {
  if (
    typeof nameValue !== "string" ||
    nameValue.trim().length < 2 ||
    nameValue.trim().length > 120 ||
    typeof emailValue !== "string" ||
    emailValue.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)
  ) {
    throw new AuthError("INVALID_USER", "User name or email is invalid.", 400);
  }
  return {
    name: nameValue.trim(),
    email: emailValue.trim().toLowerCase(),
  };
};

const validateEmployeePermissions = (value: unknown): string[] => {
  const permissions =
    value === undefined ? DEFAULT_EMPLOYEE_PERMISSIONS : value;
  if (
    !Array.isArray(permissions) ||
    permissions.some(
      (permission) =>
        typeof permission !== "string" ||
        !USER_PERMISSIONS.has(permission) ||
        permission === "users:manage" ||
        permission === "pricing:manage" ||
        permission === "reports:read"
    )
  ) {
    throw new AuthError(
      "INVALID_PERMISSIONS",
      "Employee permissions are invalid.",
      400
    );
  }
  return Array.from(new Set(permissions));
};

const addAuditLog = async (
  client: Prisma.TransactionClient,
  actorId: string | null,
  subjectGlobalUserId: string | null,
  action: string,
  metadata: Record<string, string | boolean | number>
): Promise<void> => {
  await client.authAuditLog.create({
    data: {
      id: randomUUID(),
      actorUserId: actorId ? BigInt(actorId) : null,
      subjectGlobalUserId,
      action,
      metadata,
    },
  });
};

const createActivationToken = async (
  client: Prisma.TransactionClient,
  principal: CloudPrincipal,
  globalUserId: string
): Promise<string> => {
  const token = randomBytes(32).toString("base64url");
  const minutes = Number(process.env.ACTIVATION_TOKEN_TTL_MINUTES) || 60;
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 1440) {
    throw new AuthError(
      "AUTH_CONFIGURATION_INVALID",
      "Activation token lifetime is invalid.",
      503
    );
  }
  await client.userActivationToken.create({
    data: {
      id: randomUUID(),
      globalUserId,
      tokenDigest: digest(token),
      expiresAt: new Date(Date.now() + minutes * 60_000),
      createdBy: BigInt(principal.id),
    },
  });
  return token;
};

const addUserChange = async (
  client: Prisma.TransactionClient,
  globalUserId: string,
  revision: bigint,
  action: string
): Promise<void> => {
  await client.userChangeLog.create({
    data: {
      globalUserId,
      revision,
      changePayload: { action },
    },
  });
};

const validateManagedUserRole = (role: unknown): UserRole => {
  if (role !== "employee" && role !== "admin") {
    throw new AuthError("INVALID_ROLE", "User role is invalid.", 400);
  }
  return role;
};

const activationLifetime = (): number =>
  Number(process.env.ACTIVATION_TOKEN_TTL_MINUTES) || 60;

export const listUsers = async () => {
  const users = await prisma.appUser.findMany({
    where: {
      role: { in: ["admin", "employee"] },
      globalUserId: { not: null },
    },
    orderBy: { name: "asc" },
    select: {
      globalUserId: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      activationStatus: true,
      cloudRevision: true,
      permissions: true,
    },
  });
  return users.flatMap((user) =>
    user.globalUserId
      ? [{
          id: user.globalUserId,
          name: user.name,
          email: user.email,
          role: user.role === "admin" ? "admin" as const : "employee" as const,
          isActive: user.isActive,
          activationStatus: user.activationStatus,
          revision: user.cloudRevision.toString(),
          permissions: user.role === "employee" && Array.isArray(user.permissions)
            ? user.permissions.filter(
                (permission): permission is string =>
                  typeof permission === "string"
              )
            : [],
        }]
      : []
  );
};

export const createUser = async (
  principal: CloudPrincipal,
  input: {
    name: unknown;
    email: unknown;
    role: unknown;
    permissions?: unknown;
    password: unknown;
  }
) => {
  const role = validateManagedUserRole(input.role);
  const { name, email } = validateNameEmail(input.name, input.email);
  const permissions =
    role === "employee"
      ? validateEmployeePermissions(input.permissions)
      : [];
  if (
    typeof input.password !== "string" ||
    input.password.length < 6 ||
    input.password.length > 128
  ) {
    throw new AuthError(
      "INVALID_PASSWORD",
      "Password must contain 6 to 128 characters.",
      400
    );
  }
  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
  });

  try {
    return await prisma.$transaction(async (tx) => {
      const globalUserId = randomUUID();
      const now = new Date();
      const revision = 1n;
      const inserted = await tx.appUser.create({
        data: {
          globalUserId,
          name,
          email,
          passwordHash,
          role,
          permissions,
          isActive: true,
          activationStatus: "active",
          cloudRevision: revision,
          authEpoch: 0n,
          validFrom: now,
          offlineValidUntil: new Date(now.getTime() + OFFLINE_LEASE_MS),
        },
        select: { id: true },
      });
      if (role === "employee") {
        await addUserChange(tx, globalUserId, revision, "created");
      }
      await addAuditLog(tx, principal.id, globalUserId, "user.created", {
        role,
      });
      return {
        id: globalUserId,
        name,
        email,
        role,
        isActive: true,
        activationStatus: "active",
        permissions,
        legacyId: inserted.id.toString(),
      };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AuthError("EMAIL_ALREADY_EXISTS", "Email already exists.", 409);
    }
    throw error;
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
    isActive: unknown;
  }
) => {
  const role = validateManagedUserRole(input.role);
  const { name, email } = validateNameEmail(input.name, input.email);
  const permissions =
    role === "employee"
      ? validateEmployeePermissions(input.permissions)
      : [];
  if (typeof input.isActive !== "boolean") {
    throw new AuthError("INVALID_USER", "isActive must be boolean.", 400);
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const users = await tx.$queryRaw<{
        id: bigint;
        auth_epoch: bigint;
        cloud_revision: bigint;
        session_epoch: bigint;
        role: string;
      }[]>`
        SELECT id, auth_epoch, cloud_revision, session_epoch, role FROM app_users
        WHERE global_user_id = ${globalUserId}::uuid
        FOR UPDATE
      `;
      const current = users[0];
      if (!current) {
        throw new AuthError("USER_NOT_FOUND", "User was not found.", 404);
      }
      if (current.role !== role) {
        throw new AuthError(
          "ROLE_CHANGE_NOT_ALLOWED",
          "A user's role cannot be changed after account creation.",
          400
        );
      }
      const authEpoch = current.auth_epoch + 1n;
      const revision = current.cloud_revision + 1n;
      const now = new Date();
      if (role === "admin") {
        const sessionEpoch = current.session_epoch + 1n;
        await tx.appUser.update({
          where: { globalUserId },
          data: {
            name,
            email,
            isActive: input.isActive as boolean,
            authEpoch,
            sessionEpoch,
            cloudRevision: revision,
          },
        });
        await addAuditLog(
          tx,
          principal.id,
          globalUserId,
          input.isActive ? "user.updated" : "user.deactivated",
          { role }
        );
        return {
          id: globalUserId,
          name,
          email,
          role,
          isActive: input.isActive,
          permissions: [],
          revision: revision.toString(),
        };
      }
      const offlineValidUntil = input.isActive
        ? new Date(now.getTime() + OFFLINE_LEASE_MS)
        : now;
      await tx.appUser.update({
        where: { globalUserId },
        data: {
          name,
          email,
          role,
          permissions,
          isActive: input.isActive as boolean,
          authEpoch,
          cloudRevision: revision,
          validFrom: now,
          offlineValidUntil,
        },
      });
      await addUserChange(
        tx,
        globalUserId,
        revision,
        input.isActive ? "updated" : "deactivated"
      );
      await addAuditLog(
        tx,
        principal.id,
        globalUserId,
        input.isActive ? "user.updated" : "user.deactivated",
        { role }
      );
      return {
        id: globalUserId,
        name,
        email,
        role,
        isActive: input.isActive,
        permissions,
        revision: revision.toString(),
      };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AuthError("EMAIL_ALREADY_EXISTS", "Email already exists.", 409);
    }
    throw error;
  }
};

export const resetUserPassword = async (
  principal: CloudPrincipal,
  globalUserId: string
) =>
  prisma.$transaction(async (tx) => {
    const users = await tx.$queryRaw<{
      id: bigint;
      auth_epoch: bigint;
      cloud_revision: bigint;
    }[]>`
      SELECT id, auth_epoch, cloud_revision FROM app_users
      WHERE global_user_id = ${globalUserId}::uuid AND role = 'employee'
      FOR UPDATE
    `;
    const user = users[0];
    if (!user) throw new AuthError("USER_NOT_FOUND", "User was not found.", 404);
    const authEpoch = user.auth_epoch + 1n;
    const revision = user.cloud_revision + 1n;
    const now = new Date();
    await tx.appUser.update({
      where: { globalUserId },
      data: {
        authEpoch,
        cloudRevision: revision,
        activationStatus: "pending",
        offlineValidUntil: now,
      },
    });
    await tx.userActivationToken.updateMany({
      where: { globalUserId, consumedAt: null },
      data: { consumedAt: now },
    });
    await addUserChange(tx, globalUserId, revision, "password_reset_issued");
    const activationToken = await createActivationToken(
      tx,
      principal,
      globalUserId
    );
    await addAuditLog(
      tx,
      principal.id,
      globalUserId,
      "user.password_reset_issued",
      {}
    );
    return {
      activationToken,
      activationExpiresInMinutes: activationLifetime(),
    };
  });

export const claimActivation = async (
  activationToken: string,
  requestId: string
) =>
  prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{
      id: string;
      global_user_id: string;
      request_id: string | null;
      consumed_at: Date | null;
      expires_at: Date;
      name: string;
      email: string;
      role: string;
      is_active: boolean;
      activation_status: string;
      auth_epoch: bigint;
      cloud_revision: bigint;
      permissions: Prisma.JsonValue;
    }[]>`
      SELECT t.id, t.global_user_id, t.request_id, t.consumed_at, t.expires_at,
             u.name, u.email, u.role, u.is_active, u.activation_status,
             u.auth_epoch, u.cloud_revision, u.permissions
      FROM user_activation_tokens t
      JOIN app_users u ON u.global_user_id = t.global_user_id
      WHERE t.token_digest = ${digest(activationToken)}
      FOR UPDATE OF t, u
    `;
    const token = rows[0];
    if (!token) {
      throw new AuthError("ACTIVATION_INVALID", "Activation credential is invalid.", 401);
    }
    if (token.consumed_at && token.request_id !== requestId) {
      throw new AuthError(
        "ACTIVATION_ALREADY_USED",
        "Activation credential has already been used.",
        409
      );
    }
    if (token.expires_at <= new Date() && !token.consumed_at) {
      throw new AuthError("ACTIVATION_EXPIRED", "Activation credential has expired.", 410);
    }
    if (!token.is_active || token.role !== "employee") {
      throw new AuthError("USER_REVOKED", "This user is not authorized for activation.", 403);
    }

    let authEpoch = token.auth_epoch;
    let revision = token.cloud_revision;
    if (!token.consumed_at) {
      const now = new Date();
      await tx.userActivationToken.update({
        where: { id: token.id },
        data: { consumedAt: now, requestId },
      });
      if (token.activation_status !== "active") {
        authEpoch += 1n;
        revision += 1n;
        await tx.appUser.update({
          where: { globalUserId: token.global_user_id },
          data: {
            activationStatus: "active",
            authEpoch,
            cloudRevision: revision,
            validFrom: now,
            offlineValidUntil: new Date(now.getTime() + OFFLINE_LEASE_MS),
          },
        });
        await addUserChange(tx, token.global_user_id, revision, "activated");
        await addAuditLog(
          tx,
          null,
          token.global_user_id,
          "user.activated",
          {}
        );
      }
    }

    const installation = await ensureInstallation(tx);
    const now = new Date();
    const offlineValidUntil = new Date(now.getTime() + OFFLINE_LEASE_MS);
    const permissions = Array.isArray(token.permissions)
      ? token.permissions.filter(
          (permission): permission is string =>
            typeof permission === "string"
        )
      : [];
    const grantToken = jwt.sign(
      {
        activationId: token.id,
        requestId,
        installationId: installation.installationId,
        globalUserId: token.global_user_id,
        name: token.name,
        email: token.email,
        role: "employee",
        permissions,
        authEpoch: Number(authEpoch),
        revision: Number(revision),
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
    return { grantToken };
  });

export const getInstallationStatus = async () => {
  const installation = await ensureInstallation(prisma);
  const [current, latestAck, lastEvent] = await Promise.all([
    prisma.cloudInstallation.findUnique({
      where: { id: 1 },
      include: {
        configuration: {
          include: { release: { select: { version: true, publishedAt: true } } },
        },
      },
    }),
    prisma.configurationAck.findFirst({
      where: { installationId: installation.installationId },
      orderBy: { appliedAt: "desc" },
      include: { release: { select: { version: true } } },
    }),
    prisma.cloudSyncEvent.aggregate({
      where: { installationId: installation.installationId },
      _max: { receivedAt: true },
    }),
  ]);
  if (!current) {
    throw new AuthError(
      "INSTALLATION_UNAVAILABLE",
      "The Local installation record is unavailable.",
      503
    );
  }
  return {
    installationId: current.installationId,
    status: current.status,
    lastSeenAt: current.lastSeenAt,
    latestConfiguration: current.configuration?.release
      ? {
          version: Number(current.configuration.release.version),
          publishedAt: current.configuration.release.publishedAt,
        }
      : null,
    lastAppliedConfiguration: latestAck
      ? {
          version: Number(latestAck.release.version),
          appliedAt: latestAck.appliedAt,
        }
      : null,
    lastTransactionReceivedAt: lastEvent._max.receivedAt,
  };
};

export const createAuthorizationSnapshot = async () => {
  const installation = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM cloud_installation WHERE id = 1 FOR UPDATE
    `;
    await ensureInstallation(tx);
    return tx.cloudInstallation.update({
      where: { id: 1 },
      data: { status: "active", lastSeenAt: new Date() },
      select: { installationId: true },
    });
  });
  const [users, cursor] = await Promise.all([
    prisma.appUser.findMany({
      where: { role: "employee", globalUserId: { not: null } },
      orderBy: { globalUserId: "asc" },
      select: {
        globalUserId: true,
        name: true,
        email: true,
        passwordHash: true,
        isActive: true,
        activationStatus: true,
        authEpoch: true,
        cloudRevision: true,
        permissions: true,
      },
    }),
    prisma.userChangeLog.aggregate({ _max: { cursor: true } }),
  ]);
  const now = new Date();
  const payload = {
    installationId: installation.installationId,
    cloudAuthorizedAt: now.toISOString(),
    policyVersion: Number(cursor._max.cursor ?? 0n),
    users: users.flatMap((user) =>
      user.globalUserId
        ? [{
            globalUserId: user.globalUserId,
            name: user.name,
            email: user.email,
            role: "employee" as const,
            active: user.isActive,
            activated: user.activationStatus === "active",
            initialPasswordVerifier: user.passwordHash,
            authEpoch: Number(user.authEpoch),
            revision: Number(user.cloudRevision),
            permissions: Array.isArray(user.permissions)
              ? user.permissions.filter(
                  (permission): permission is string =>
                    typeof permission === "string"
                )
              : [],
            validFrom: now.toISOString(),
            offlineValidUntil: new Date(now.getTime() + OFFLINE_LEASE_MS).toISOString(),
          }]
        : []
    ),
  };
  const signedSnapshot = jwt.sign(payload, getSigningPrivateKey(), {
    algorithm: "RS256",
    issuer: CLOUD_AUTH_ISSUER,
    audience: "local-auth-single-installation",
    expiresIn: "5m",
  });
  return { signedSnapshot };
};
