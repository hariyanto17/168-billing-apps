import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../db/prisma";
import {
  AuthError,
  CloudPrincipal,
  revokeCloudSession as revokeSessionToken,
} from "../services/authService";

interface LocalDevicePrincipal {
  installationId: string;
  deviceId: string;
}

const SESSION_COOKIE = "cloud_session";
const CLOUD_ISSUER = "api-relay-cloud";
const CLOUD_AUDIENCE = "cloud-fe";
const COOKIE_AGE_MS = 12 * 60 * 60 * 1000;

declare global {
  namespace Express {
    interface Request {
      cloudPrincipal?: CloudPrincipal;
      localDevicePrincipal?: LocalDevicePrincipal;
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
    principal.role !== "admin"
  ) {
    response.status(403).json({
      status: "error",
      code: "FORBIDDEN",
      message: "This operation is not allowed.",
      data: null,
      meta: {},
    });
    return;
  }
  next();
};

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const rejectDeviceRequest = (
  response: Response,
  code: string,
  message: string,
  status: number
): void => {
  response.status(status).json({
    status: "error",
    code,
    message,
    data: null,
    meta: {},
  });
};

export const requireLocalDeviceAuth = (
  request: Request,
  response: Response,
  next: NextFunction
): void => {
  void (async () => {
    try {
      const authorization = request.header("authorization") || "";
      const match = /^Bearer ([^\s]+)$/.exec(authorization);
      if (!match) {
        rejectDeviceRequest(
          response,
          "DEVICE_AUTH_REQUIRED",
          "A registered Local device credential is required.",
          401
        );
        return;
      }
      const decoded = jwt.decode(match[1]);
      if (
        !decoded ||
        typeof decoded === "string" ||
        typeof decoded.sub !== "string" ||
        !uuidPattern.test(decoded.sub) ||
        typeof decoded.installationId !== "string" ||
        !uuidPattern.test(decoded.installationId) ||
        decoded.deviceId !== decoded.sub
      ) {
        rejectDeviceRequest(
          response,
          "DEVICE_AUTH_INVALID",
          "Local device credential is invalid.",
          401
        );
        return;
      }

      const [device, installation] = await Promise.all([
        prisma.installationDevice.findUnique({
          where: { id: decoded.sub },
          include: {
            keys: {
              where: {
                status: "active",
                revokedAt: null,
                OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
              },
              orderBy: { createdAt: "desc" },
            },
          },
        }),
        prisma.cloudInstallation.findUnique({
          where: { id: 1 },
          select: { installationId: true, status: true, activeDeviceId: true },
        }),
      ]);
      if (
        !device ||
        device.status !== "active" ||
        device.installationId !== decoded.installationId ||
        installation?.installationId !== decoded.installationId ||
        installation.status !== "active" ||
        installation.activeDeviceId !== device.id
      ) {
        rejectDeviceRequest(
          response,
          "DEVICE_REVOKED",
          "Local device is not active for this Cloud installation.",
          401
        );
        return;
      }

      let verified: jwt.JwtPayload | null = null;
      for (const key of device.keys) {
        try {
          const candidate = jwt.verify(match[1], key.publicKeyPem, {
            algorithms: ["RS256"],
            issuer: `api-relay-local-device:${device.id}`,
            audience: "api-relay-cloud-device",
            maxAge: "90s",
            clockTolerance: 10,
          });
          if (candidate && typeof candidate !== "string") {
            verified = candidate;
            break;
          }
        } catch {
          continue;
        }
      }
      if (
        !verified ||
        verified.sub !== device.id ||
        verified.deviceId !== device.id ||
        verified.installationId !== device.installationId ||
        typeof verified.jti !== "string" ||
        typeof verified.iat !== "number"
      ) {
        rejectDeviceRequest(
          response,
          "DEVICE_AUTH_INVALID",
          "Local device credential is invalid or expired.",
          401
        );
        return;
      }

      request.localDevicePrincipal = {
        installationId: device.installationId,
        deviceId: device.id,
      };
      await Promise.all([
        prisma.installationDevice.update({
          where: { id: device.id },
          data: { lastSeenAt: new Date() },
        }),
        prisma.cloudInstallation.update({
          where: { id: 1 },
          data: { lastSeenAt: new Date() },
        }),
      ]);
      next();
    } catch (error) {
      if (response.headersSent) return;
      const authError =
        error instanceof AuthError
          ? error
          : new AuthError(
              "DEVICE_AUTH_UNAVAILABLE",
              "Local device authentication is temporarily unavailable.",
              503
            );
      rejectDeviceRequest(
        response,
        authError.code,
        authError.message,
        authError.httpStatus
      );
    }
  })();
};
