import { NextFunction, Request, Response } from "express";
import {
  AuthError,
  authorizeLocalAction,
  isLocalSessionEpochCurrent,
  LocalPrincipal,
  verifyLocalSession,
} from "../services/authService";

const SESSION_COOKIE = "local_session";

declare global {
  namespace Express {
    interface Request {
      localPrincipal?: LocalPrincipal;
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

export const localSessionCookie = (token: string, response: Response): void => {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${secure}`
  );
};

export const clearLocalSessionCookie = (response: Response): void => {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`
  );
};

export const getLocalSessionPrincipal = (request: Request): LocalPrincipal => {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) throw new AuthError("UNAUTHORIZED", "A Local session is required.", 401);
  return verifyLocalSession(token);
};

export const requireLocalAuth = async (
  request: Request,
  response: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const principal = getLocalSessionPrincipal(request);
    if (!(await isLocalSessionEpochCurrent(principal))) {
      throw new AuthError("UNAUTHORIZED", "A valid Local session is required.", 401);
    }
    request.localPrincipal = principal;
    next();
  } catch (error) {
    const authError =
      error instanceof AuthError
        ? error
        : new AuthError(
            "AUTHORIZATION_UNAVAILABLE",
            "Local session validation is unavailable.",
            503
          );
    response.status(authError.httpStatus).json({
      status: "error",
      code: authError.code,
      message: authError.message,
      data: null,
      meta: {},
    });
  }
};

export const requireLocalPermission = (permission: string) => async (
  request: Request,
  response: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const principal = request.localPrincipal;
    if (!principal || !(await authorizeLocalAction(principal, permission))) {
      response.status(403).json({
        status: "error",
        code: "FORBIDDEN",
        message: "This operation is not allowed by the current Local authorization.",
        data: null,
        meta: {},
      });
      return;
    }
    next();
  } catch (error) {
    const authError =
      error instanceof AuthError
        ? error
        : new AuthError("AUTHORIZATION_UNAVAILABLE", "Local authorization is unavailable.", 503);
    response.status(authError.httpStatus).json({
      status: "error",
      code: authError.code,
      message: authError.message,
      data: null,
      meta: {},
    });
  }
};
