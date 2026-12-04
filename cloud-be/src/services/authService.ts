import argon2 from "argon2";
import bcrypt from "bcryptjs";
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  randomBytes,
  randomUUID,
} from "crypto";
import jwt, { JwtPayload } from "jsonwebtoken";
import { Prisma } from "../generated/prisma/client";
import { prisma } from "../db/prisma";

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
  "pricing:manage",
  "reports:read",
]);
const DEFAULT_EMPLOYEE_PERMISSIONS = [
  "relay:control",
  "table:transfer",
  "transaction:resolve",
];
const DEFAULT_ADMIN_PERMISSIONS = Array.from(USER_PERMISSIONS);

const verifyPassword = (password: string, passwordHash: string): Promise<boolean> => {
  if (passwordHash.startsWith("$argon2id$")) {
    return argon2.verify(passwordHash, password);
  }
  if (/^\$2[aby]\$/.test(passwordHash)) {
    return bcrypt.compare(password, passwordHash);
  }
  return Promise.resolve(false);
};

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

interface SessionUser {
  id: bigint;
  globalUserId: string | null;
  organizationId: string | null;
  name: string;
  email: string;
  passwordHash: string | null;
  role: UserRole;
  isActive: boolean;
  authEpoch: bigint;
  sessionEpoch: bigint;
}

type AuthTransaction = Prisma.TransactionClient;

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

export const issueCloudSession = (user: SessionUser): string =>
  jwt.sign(
    {
      globalUserId: user.globalUserId,
      organizationId: user.organizationId,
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
      organizationId: true,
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
      organizationId: user.organizationId,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
    },
  };
};

const digest = (value: string): Uint8Array<ArrayBuffer> => {
  const source = createHash("sha256").update(value, "utf8").digest();
  const result = new Uint8Array(source.byteLength);
  result.set(source);
  return result;
};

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
  client: AuthTransaction,
  organizationId: string,
  branchIds: string[]
): Promise<void> => {
  const count = await client.branch.count({
    where: { organizationId, id: { in: branchIds } },
  });
  if (count !== branchIds.length) {
    throw new AuthError("INVALID_BRANCHES", "A branch is outside this organization.", 403);
  }
};

const addAuditLog = async (
  client: AuthTransaction,
  organizationId: string,
  actorId: string,
  subjectGlobalUserId: string | null,
  action: string,
  metadata: Record<string, string | boolean | number>
): Promise<void> => {
  await client.authAuditLog.create({
    data: {
      id: randomUUID(),
      organizationId,
      actorUserId: BigInt(actorId),
      subjectGlobalUserId,
      action,
      metadata,
    },
  });
};

const issueActivationToken = async (
  client: AuthTransaction,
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
  await client.userActivationToken.create({
    data: {
      id: randomUUID(),
      organizationId,
      globalUserId,
      branchId,
      tokenDigest: digest(token),
      expiresAt: new Date(Date.now() + minutes * 60_000),
      createdBy: BigInt(principal.id),
    },
  });
  return token;
};

export const listBranches = async (principal: CloudPrincipal) => {
  const organizationId = requireOrganization(principal);
  const branches = await prisma.branch.findMany({
    where: { organizationId },
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true, businessTimezone: true },
  });
  return branches.map((branch) => ({
    id: branch.id,
    code: branch.code,
    name: branch.name,
    businessTimezone: branch.businessTimezone,
  }));
};

export const listDevices = async (principal: CloudPrincipal) => {
  const organizationId = requireOrganization(principal);
  const devices = await prisma.cashierDevice.findMany({
    where: { branch: { organizationId } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      branchId: true,
      label: true,
      status: true,
      createdAt: true,
      lastSeenAt: true,
      branch: { select: { code: true, name: true } },
      syncNodes: { take: 1, select: { id: true } },
    },
  });
  return devices.map((device) => ({
    id: device.id,
    branchId: device.branchId,
    branchCode: device.branch.code,
    branchName: device.branch.name,
    label: device.label,
    status: device.status,
    createdAt: device.createdAt,
    lastSeenAt: device.lastSeenAt,
    syncNodeId: device.syncNodes[0]?.id ?? null,
  }));
};

export const revokeDevice = async (
  principal: CloudPrincipal,
  deviceId: string
): Promise<{ id: string; status: "revoked" }> => {
  const organizationId = requireOrganization(principal);
  return prisma.$transaction(async (tx) => {
    // Prisma has no row-lock API; retain the device/node lock around the revocation.
    const devices = await tx.$queryRaw<{ id: string; sync_node_id: string }[]>`
      SELECT d.id, n.id AS sync_node_id
      FROM cashier_devices d
      JOIN branches b ON b.id = d.branch_id
      JOIN sync_nodes n
        ON n.cashier_device_id = d.id AND n.branch_id = d.branch_id
      WHERE d.id = ${deviceId}::uuid AND b.organization_id = ${organizationId}::uuid
      FOR UPDATE OF d, n
    `;
    const device = devices[0];
    if (!device) {
      throw new AuthError("DEVICE_NOT_FOUND", "Device was not found.", 404);
    }
    await tx.cashierDevice.updateMany({
      where: { id: deviceId },
      data: { status: "revoked" },
    });
    await tx.syncNode.updateMany({
      where: { id: device.sync_node_id },
      data: { status: "revoked" },
    });
    await addAuditLog(tx, organizationId, principal.id, null, "device.revoked", {
      deviceId,
    });
    return { id: deviceId, status: "revoked" };
  });
};

export const listUsers = async (principal: CloudPrincipal) => {
  const organizationId = requireOrganization(principal);
  const users = await prisma.appUser.findMany({
    where: { organizationId, globalUserId: { not: null } },
    orderBy: { name: "asc" },
    select: {
      globalUserId: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      activationStatus: true,
      cloudRevision: true,
      grants: {
        select: {
          branchId: true,
          role: true,
          permissions: true,
          isActive: true,
        },
      },
    },
  });
  return users.map((user) => ({
    id: user.globalUserId,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    activationStatus: user.activationStatus,
    revision: user.cloudRevision.toString(),
    grants: user.grants.map((grant) => ({
      branchId: grant.branchId,
      role: grant.role,
      permissions: grant.permissions,
      active: grant.isActive,
    })),
  }));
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

  try {
    return await prisma.$transaction(async (tx) => {
      await assertBranchOwnership(tx, organizationId, branchIds);
      const globalUserId = randomUUID();
      const inserted = await tx.appUser.create({
        data: {
          globalUserId,
          organizationId,
          name,
          email,
          passwordHash: null,
          role,
          isActive: true,
          activationStatus: "pending",
          cloudRevision: 1n,
          authEpoch: 0n,
        },
        select: { id: true },
      });
      const validFrom = new Date();
      const offlineValidUntil = new Date(validFrom.getTime() + 24 * 60 * 60 * 1000);
      for (const branchId of branchIds) {
        await tx.userBranchGrant.create({
          data: {
            organizationId,
            globalUserId,
            branchId,
            role,
            permissions,
            revision: 1n,
            authEpoch: 0n,
            validFrom,
            offlineValidUntil,
            isActive: true,
          },
        });
      }
      await tx.userChangeLog.create({
        data: {
          organizationId,
          globalUserId,
          branchId: null,
          revision: 1n,
          changePayload: { action: "created" },
        },
      });
      const activationToken = await issueActivationToken(
        tx,
        principal,
        organizationId,
        globalUserId,
        activationBranchId
      );
      await addAuditLog(tx, organizationId, principal.id, globalUserId, "user.created", {
        role,
        branchCount: branchIds.length,
      });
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
    branchIds: unknown;
    isActive: unknown;
  }
) => {
  const organizationId = requireOrganization(principal);
  const { name, email } = validateNameEmail(input.name, input.email);
  const { role, permissions } = validateRolePermissions(input.role, input.permissions);
  const branchIds = validateBranchIds(input.branchIds, false);
  const isActive = input.isActive;
  if (typeof isActive !== "boolean") {
    throw new AuthError("INVALID_USER", "isActive must be boolean.", 400);
  }
  try {
    return await prisma.$transaction(async (tx) => {
      await assertBranchOwnership(tx, organizationId, branchIds);
      // Prisma has no row-lock API; keep concurrent revisions serialized.
      const users = await tx.$queryRaw<{
        id: bigint;
        auth_epoch: bigint;
        cloud_revision: bigint;
      }[]>`
        SELECT id, auth_epoch, cloud_revision FROM app_users
        WHERE organization_id = ${organizationId}::uuid
          AND global_user_id = ${globalUserId}::uuid
        FOR UPDATE
      `;
      const current = users[0];
      if (!current) throw new AuthError("USER_NOT_FOUND", "User was not found.", 404);
      const newEpoch = current.auth_epoch + 1n;
      const revision = current.cloud_revision + 1n;
      const now = new Date();
      await tx.appUser.update({
        where: { id: current.id },
        data: {
          name,
          email,
          role,
          isActive,
          authEpoch: newEpoch,
          cloudRevision: revision,
          ...(!isActive ? { activationStatus: "active" } : {}),
        },
      });
      await tx.userBranchGrant.updateMany({
        where: { organizationId, globalUserId },
        data: {
          isActive: false,
          authEpoch: newEpoch,
          revision,
          offlineValidUntil: now,
          updatedAt: now,
        },
      });
      const validFrom = new Date();
      const offlineValidUntil = new Date(validFrom.getTime() + 24 * 60 * 60 * 1000);
      for (const branchId of branchIds) {
        await tx.userBranchGrant.upsert({
          where: { globalUserId_branchId: { globalUserId, branchId } },
          create: {
            organizationId,
            globalUserId,
            branchId,
            role,
            permissions,
            revision,
            authEpoch: newEpoch,
            validFrom,
            offlineValidUntil,
            isActive,
          },
          update: {
            role,
            permissions,
            revision,
            authEpoch: newEpoch,
            validFrom,
            offlineValidUntil,
            isActive,
            updatedAt: validFrom,
          },
        });
      }
      await tx.userChangeLog.create({
        data: {
          organizationId,
          globalUserId,
          branchId: null,
          revision,
          changePayload: { action: isActive ? "updated" : "deactivated" },
        },
      });
      await addAuditLog(
        tx,
        organizationId,
        principal.id,
        globalUserId,
        isActive ? "user.updated" : "user.deactivated",
        { role, branchCount: branchIds.length }
      );
      return { id: globalUserId, name, email, role, isActive, branchIds, permissions };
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
  globalUserId: string,
  branchId: string
) => {
  const organizationId = requireOrganization(principal);
  return prisma.$transaction(async (tx) => {
    // Prisma has no row-lock API; keep concurrent revisions serialized.
    const users = await tx.$queryRaw<{
      id: bigint;
      auth_epoch: bigint;
      cloud_revision: bigint;
    }[]>`
      SELECT id, auth_epoch, cloud_revision FROM app_users
      WHERE organization_id = ${organizationId}::uuid
        AND global_user_id = ${globalUserId}::uuid
      FOR UPDATE
    `;
    const user = users[0];
    if (!user) throw new AuthError("USER_NOT_FOUND", "User was not found.", 404);
    const grant = await tx.userBranchGrant.findFirst({
      where: { organizationId, globalUserId, branchId, isActive: true },
      select: { branchId: true },
    });
    if (!grant) throw new AuthError("INVALID_BRANCHES", "User has no access to this branch.", 403);
    const newEpoch = user.auth_epoch + 1n;
    const revision = user.cloud_revision + 1n;
    const now = new Date();
    await tx.appUser.update({
      where: { id: user.id },
      data: { authEpoch: newEpoch, cloudRevision: revision, activationStatus: "pending" },
    });
    await tx.userBranchGrant.updateMany({
      where: { organizationId, globalUserId },
      data: { authEpoch: newEpoch, revision, updatedAt: now },
    });
    await tx.userActivationToken.updateMany({
      where: { organizationId, globalUserId, consumedAt: null },
      data: { consumedAt: now },
    });
    await tx.userChangeLog.create({
      data: {
        organizationId,
        globalUserId,
        branchId: null,
        revision,
        changePayload: { action: "password_reset_issued" },
      },
    });
    const token = await issueActivationToken(
      tx,
      principal,
      organizationId,
      globalUserId,
      branchId
    );
    await addAuditLog(tx, organizationId, principal.id, globalUserId, "user.password_reset_issued", {});
    return {
      activationToken: token,
      activationExpiresInMinutes: Number(process.env.ACTIVATION_TOKEN_TTL_MINUTES) || 60,
    };
  });
};

export const claimActivation = async (activationToken: string, requestId: string) => {
  return prisma.$transaction(async (tx) => {
    // Prisma cannot lock these joined rows; retain the token, user, and grant locks.
    const rows = await tx.$queryRaw<{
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
      auth_epoch: bigint;
      cloud_revision: bigint;
      permissions: string[];
      grant_active: boolean;
    }[]>`
      SELECT t.id, t.organization_id, t.global_user_id, t.branch_id,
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
      WHERE t.token_digest = ${digest(activationToken)}
      FOR UPDATE OF t, u, g
    `;
    const token = rows[0];
    if (!token) throw new AuthError("ACTIVATION_INVALID", "Activation credential is invalid.", 401);
    if (token.consumed_at && token.request_id !== requestId) {
      throw new AuthError("ACTIVATION_ALREADY_USED", "Activation credential has already been used.", 409);
    }
    if (token.expires_at <= new Date() && !token.consumed_at) {
      throw new AuthError("ACTIVATION_EXPIRED", "Activation credential has expired.", 410);
    }
    if (!token.is_active || !token.grant_active) {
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
      await tx.appUser.updateMany({
        where: { globalUserId: token.global_user_id },
        data: { activationStatus: "active" },
      });
      if (token.activation_status !== "active") {
        authEpoch += 1n;
        revision += 1n;
        const offlineValidUntil = new Date(now.getTime() + 24 * 60 * 60 * 1000);
        await tx.appUser.update({
          where: {
            organizationId_globalUserId: {
              organizationId: token.organization_id,
              globalUserId: token.global_user_id,
            },
          },
          data: { authEpoch, cloudRevision: revision },
        });
        await tx.userBranchGrant.updateMany({
          where: {
            organizationId: token.organization_id,
            globalUserId: token.global_user_id,
          },
          data: {
            authEpoch,
            revision,
            validFrom: now,
            offlineValidUntil,
            updatedAt: now,
          },
        });
        await tx.userChangeLog.create({
          data: {
            organizationId: token.organization_id,
            globalUserId: token.global_user_id,
            branchId: token.branch_id,
            revision,
            changePayload: { action: "activated" },
          },
        });
        await tx.authAuditLog.create({
          data: {
            id: randomUUID(),
            organizationId: token.organization_id,
            subjectGlobalUserId: token.global_user_id,
            action: "user.activated",
            metadata: { branchId: token.branch_id },
          },
        });
      }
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
};

export const issueDeviceEnrollment = async (
  principal: CloudPrincipal,
  branchId: string
) => {
  const organizationId = requireOrganization(principal);
  const token = randomBytes(32).toString("base64url");
  await prisma.$transaction(async (tx) => {
    const branch = await tx.branch.findFirst({
      where: { id: branchId, organizationId },
      select: { id: true },
    });
    if (!branch) throw new AuthError("INVALID_BRANCHES", "Branch was not found.", 404);
    await tx.deviceEnrollment.create({
      data: {
        id: randomUUID(),
        branchId,
        codeDigest: digest(token),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });
    await addAuditLog(
      tx,
      organizationId,
      principal.id,
      null,
      "device.enrollment_issued",
      { branchId }
    );
  });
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
  return prisma.$transaction(async (tx) => {
    // Prisma cannot lock the enrollment row while joining its tenant context.
    const enrollments = await tx.$queryRaw<{
      id: string;
      branch_id: string;
      expires_at: Date;
      consumed_at: Date | null;
      enrollment_request_id: string | null;
      cashier_device_id: string | null;
      sync_node_id: string | null;
      public_key_sha256: Uint8Array | null;
      organization_id: string;
      organization_name: string;
      branch_code: string;
      branch_name: string;
      business_timezone: string;
    }[]>`
      SELECT e.id, e.branch_id, e.expires_at, e.consumed_at,
             e.enrollment_request_id, e.cashier_device_id, e.sync_node_id,
             e.public_key_sha256, b.organization_id, o.name AS organization_name,
             b.code AS branch_code, b.name AS branch_name,
             b.business_timezone
      FROM device_enrollments e
      JOIN branches b ON b.id = e.branch_id
      JOIN organizations o ON o.id = b.organization_id
      WHERE e.code_digest = ${digest(enrollmentCode)}
      FOR UPDATE OF e
    `;
    const row = enrollments[0];
    if (!row) throw new AuthError("ENROLLMENT_INVALID", "Device enrollment code is invalid.", 401);
    if (row.consumed_at) {
      if (
        row.enrollment_request_id !== requestId ||
        !row.public_key_sha256 ||
        !Buffer.from(row.public_key_sha256).equals(keyFingerprint) ||
        !row.cashier_device_id ||
        !row.sync_node_id
      ) {
        throw new AuthError("ENROLLMENT_ALREADY_USED", "Device enrollment code has already been used.", 409);
      }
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
    if (row.expires_at <= new Date()) {
      throw new AuthError("ENROLLMENT_EXPIRED", "Device enrollment code has expired.", 410);
    }
    const deviceId = randomUUID();
    const syncNodeId = randomUUID();
    const now = new Date();
    await tx.cashierDevice.create({
      data: { id: deviceId, branchId: row.branch_id, label: label.trim(), status: "active" },
    });
    await tx.syncNode.create({
      data: {
        id: syncNodeId,
        branchId: row.branch_id,
        status: "active",
        cashierDeviceId: deviceId,
      },
    });
    await tx.syncNodeKey.create({
      data: { id: randomUUID(), syncNodeId, publicKeyPem: publicKey, status: "active" },
    });
    await tx.deviceEnrollment.update({
      where: { id: row.id },
      data: {
        consumedAt: now,
        enrollmentRequestId: requestId,
        cashierDeviceId: deviceId,
        syncNodeId,
        publicKeySha256: keyFingerprint,
      },
    });
    await tx.authAuditLog.create({
      data: {
        id: randomUUID(),
        organizationId: row.organization_id,
        action: "device.enrolled",
        metadata: { branchId: row.branch_id, deviceId },
      },
    });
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
  });
};

export const authenticateSyncNode = async (token: string) => {
  let claims: JwtPayload;
  let deviceActive = false;
  try {
    const unverified = jwt.decode(token);
    if (!unverified || typeof unverified === "string" || !unverified.sub) {
      throw new Error("Missing sync-node identity.");
    }
    const key = await prisma.syncNodeKey.findFirst({
      where: {
        syncNodeId: unverified.sub,
        status: "active",
        syncNode: { cashierDeviceId: { not: null } },
      },
      select: {
        publicKeyPem: true,
        syncNode: {
          select: {
            status: true,
            cashierDevice: { select: { id: true, status: true } },
          },
        },
      },
    });
    if (!key?.syncNode.cashierDevice) throw new Error("Unknown sync node.");
    const verified = jwt.verify(token, key.publicKeyPem, {
      algorithms: ["RS256"],
      issuer: `sync-node:${unverified.sub}`,
      audience: CLOUD_SYNC_AUDIENCE,
      clockTolerance: 30,
      maxAge: "2m",
    });
    if (!verified || typeof verified === "string") throw new Error("Invalid assertion.");
    claims = verified;
    deviceActive =
      key.syncNode.status === "active" &&
      key.syncNode.cashierDevice.status === "active";
    await prisma.cashierDevice.updateMany({
      where: { id: key.syncNode.cashierDevice.id, status: "active" },
      data: { lastSeenAt: new Date() },
    });
    return { syncNodeId: String(claims.sub), deviceActive };
  } catch {
    throw new AuthError("SYNC_NODE_UNAUTHORIZED", "Authorized Local device credentials are required.", 401);
  }
};

export const createAuthorizationSnapshot = async (syncNodeId: string) => {
  const identity = await prisma.syncNode.findUnique({
    where: { id: syncNodeId },
    select: {
      branchId: true,
      status: true,
      branch: { select: { organizationId: true } },
      cashierDevice: { select: { status: true } },
    },
  });
  if (!identity?.cashierDevice) {
    throw new AuthError("SYNC_NODE_UNAUTHORIZED", "Local device is revoked.", 401);
  }
  const deviceActive =
    identity.status === "active" && identity.cashierDevice.status === "active";
  const now = new Date();
  const grants = deviceActive
    ? await prisma.userBranchGrant.findMany({
        where: {
          branchId: identity.branchId,
          organizationId: identity.branch.organizationId,
        },
        orderBy: { globalUserId: "asc" },
        select: {
          globalUserId: true,
          role: true,
          isActive: true,
          authEpoch: true,
          revision: true,
          permissions: true,
          user: {
            select: {
              name: true,
              email: true,
              isActive: true,
              activationStatus: true,
            },
          },
        },
      })
    : [];
  const cursor = await prisma.userChangeLog.aggregate({
    where: { organizationId: identity.branch.organizationId },
    _max: { cursor: true },
  });
  const payload = {
    syncNodeId,
    organizationId: identity.branch.organizationId,
    branchId: identity.branchId,
    deviceActive,
    cloudAuthorizedAt: now.toISOString(),
    policyVersion: Number(cursor._max.cursor ?? 0n),
    users: grants.map((grant) => ({
      globalUserId: grant.globalUserId,
      name: grant.user.name,
      email: grant.user.email,
      role: grant.role,
      active: grant.user.isActive && grant.isActive,
      activated: grant.user.activationStatus === "active",
      authEpoch: Number(grant.authEpoch),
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
