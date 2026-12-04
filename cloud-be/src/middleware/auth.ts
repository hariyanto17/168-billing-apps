import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../db/prisma";
import {
  AuthError,
  authenticateSyncNode,
  CloudPrincipal,
  revokeCloudSession as revokeSessionToken,
} from "../services/authService";

const SESSION_COOKIE = "cloud_session";
const CLOUD_ISSUER = "api-relay-cloud";
const CLOUD_AUDIENCE = "cloud-fe";
const COOKIE_AGE_MS = 12 * 60 * 60 * 1000;

declare global {
  namespace Express {
    interface Request {
      cloudPrincipal?: CloudPrincipal;
      syncNodeId?: string;
      syncNodeActive?: boolean;
    }
  }
}

const getCookie = (request: Request, name: string): string | null => {
  const header = request.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...valueParts] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(valueParts.join("="));
      } catch {
        return null;
      }
    }
  }
  return null;
};

export const getCloudSessionToken = (request: Request): string | null =>
  getCookie(request, SESSION_COOKIE);

const getSessionSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new AuthError("AUTH_CONFIGURATION_MISSING", "Cloud session signing is unavailable.", 503);
  }
  return secret;
};

export const cloudSessionCookie = (token: string, response: Response): void => {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${COOKIE_AGE_MS / 1000}${secure}`
  );
};

export const clearCloudSessionCookie = (response: Response): void => {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`
  );
};

export const revokeCloudSession = async (request: Request): Promise<void> => {
  await revokeSessionToken(getCloudSessionToken(request));
};

export const requireCloudAuth = async (
  request: Request,
  response: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = getCookie(request, SESSION_COOKIE);
    if (!token) throw new AuthError("UNAUTHORIZED", "A Cloud administrator session is required.", 401);
    const verified = jwt.verify(token, getSessionSecret(), {
      algorithms: ["HS256"],
      issuer: CLOUD_ISSUER,
      audience: CLOUD_AUDIENCE,
      clockTolerance: 30,
    });
    if (!verified || typeof verified === "string" || !verified.sub) {
      throw new AuthError("UNAUTHORIZED", "A Cloud administrator session is required.", 401);
    }
    if (
      typeof verified.sessionEpoch !== "number" ||
      !Number.isSafeInteger(verified.sessionEpoch)
    ) {
      throw new AuthError("UNAUTHORIZED", "A Cloud administrator session is required.", 401);
    }
    const user = await prisma.appUser.findUnique({
      where: { id: BigInt(verified.sub) },
      select: {
        id: true,
        globalUserId: true,
        organizationId: true,
        name: true,
        email: true,
        role: true,
        authEpoch: true,
        sessionEpoch: true,
        isActive: true,
      },
    });
    if (
      !user ||
      !user.isActive ||
      user.role !== "admin" ||
      Number(user.authEpoch) !== Number(verified.authEpoch) ||
      Number(user.sessionEpoch) !== verified.sessionEpoch
    ) {
      throw new AuthError("UNAUTHORIZED", "Cloud administrator session is no longer valid.", 401);
    }
    request.cloudPrincipal = {
      id: String(user.id),
      globalUserId: user.globalUserId,
      organizationId: user.organizationId,
      name: user.name,
      email: user.email,
      role: user.role,
      authEpoch: Number(user.authEpoch),
      isActive: user.isActive,
    };
    next();
  } catch (error) {
    const authError =
      error instanceof AuthError
        ? error
        : new AuthError("UNAUTHORIZED", "A Cloud administrator session is required.", 401);
    response.status(authError.httpStatus).json({
      status: "error",
      code: authError.code,
      message: authError.message,
      data: null,
      meta: {},
    });
  }
};

export const requireCloudPermission = (permission: string) => (
  request: Request,
  response: Response,
  next: NextFunction
): void => {
  const principal = request.cloudPrincipal;
  if (
    !principal ||
    principal.role !== "admin" ||
    !principal.organizationId ||
    (permission === "users:manage" && !principal.globalUserId)
  ) {
    response.status(403).json({
      status: "error",
      code: principal?.organizationId ? "FORBIDDEN" : "ORGANIZATION_NOT_MAPPED",
      message: principal?.organizationId
        ? "This operation is not allowed."
        : "This administrator has not been explicitly assigned to an organization.",
      data: null,
      meta: {},
    });
    return;
  }
  next();
};

export const requireSyncNode = async (
  request: Request,
  response: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authorization = request.header("authorization") || "";
    const match = /^Bearer ([^\s]+)$/.exec(authorization);
    if (!match) throw new AuthError("SYNC_NODE_UNAUTHORIZED", "Device credentials are required.", 401);
    const result = await authenticateSyncNode(match[1]);
    request.syncNodeId = result.syncNodeId;
    request.syncNodeActive = result.deviceActive;
    next();
  } catch (error) {
    const authError =
      error instanceof AuthError
        ? error
        : new AuthError("SYNC_NODE_UNAUTHORIZED", "Device credentials are required.", 401);
    response.status(authError.httpStatus).json({
      status: "error",
      code: authError.code,
      message: authError.message,
      data: null,
      meta: {},
    });
  }
};

export const requireActiveSyncNode = (
  request: Request,
  response: Response,
  next: NextFunction
): void => {
  if (!request.syncNodeId || request.syncNodeActive !== true) {
    response.status(403).json({
      status: "error",
      code: "SYNC_NODE_REVOKED",
      message: "This Local device is not authorized to synchronize data.",
      data: null,
      meta: {},
    });
    return;
  }
  next();
};
