import { Request, Response, Router } from "express";
import {
  activateUser,
  AuthError,
  authenticateUser,
  changePassword,
  enrollDevice,
  getAuthenticatedUser,
  getInstallationEnrollmentStatus,
  getAuthorizationStatus,
  revokeLocalSession,
} from "../services/authService";
import {
  clearLocalSessionCookie,
  getLocalSessionPrincipal,
  localSessionCookie,
  requireLocalAuth,
} from "../middleware/auth";

const router = Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

router.get(
  "/auth/installation-status",
  async (_request: Request, response: Response) => {
    try {
      response.json({
        status: "success",
        message: "Local installation status loaded.",
        data: await getInstallationEnrollmentStatus(),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Local installation status is unavailable.");
    }
  }
);

router.post(
  "/auth/devices/enroll",
  async (request: Request, response: Response) => {
    const { enrollmentCode, force } = request.body ?? {};
    if (
      typeof enrollmentCode !== "string" ||
      enrollmentCode.length < 40 ||
      enrollmentCode.length > 128 ||
      (force !== undefined && typeof force !== "boolean")
    ) {
      response.status(400).json({
        status: "error",
        code: "INVALID_ENROLLMENT_CODE",
        message: "A valid Cloud device enrollment code is required.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      await enrollDevice(enrollmentCode.trim(), force === true);
      response.status(201).json({
        status: "success",
        message: "Local device enrolled and synchronized.",
        data: { enrolled: true },
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Local device enrollment failed.");
    }
  }
);

const sendError = (response: Response, error: unknown, fallback: string): void => {
  const authError =
    error instanceof AuthError
      ? error
      : new AuthError("AUTH_UNAVAILABLE", fallback, 503);
  if (!(error instanceof AuthError)) {
    console.error(
      `[Auth] Request failed (${error instanceof Error ? `${error.name}: ${error.message}` : "unknown"}).`
    );
  }
  response.status(authError.httpStatus).json({
    status: "error",
    code: authError.code,
    message: authError.message,
    data: null,
    meta: {},
  });
};

router.post("/auth/login", async (request: Request, response: Response) => {
  const { email, password } = request.body ?? {};
  if (
    typeof email !== "string" ||
    !emailPattern.test(email) ||
    typeof password !== "string" ||
    password.length > 128
  ) {
    response.status(400).json({
      status: "error",
      code: "INVALID_LOGIN_REQUEST",
      message: "Email and password are required.",
      data: null,
      meta: {},
    });
    return;
  }
  try {
    const result = await authenticateUser(email, password);
    localSessionCookie(result.token, response);
    response.json({
      status: "success",
      message: "Login successful.",
      data: { user: result.user },
      meta: {},
    });
  } catch (error) {
    sendError(response, error, "Local login is unavailable.");
  }
});

router.post("/auth/activate", async (request: Request, response: Response) => {
  const { activationToken, password, requestId } = request.body ?? {};
  if (
    typeof activationToken !== "string" ||
    activationToken.length < 40 ||
    activationToken.length > 128 ||
    typeof password !== "string" ||
    password.length < 6 ||
    password.length > 128 ||
    typeof requestId !== "string" ||
    !uuidPattern.test(requestId)
  ) {
    response.status(400).json({
      status: "error",
      code: "INVALID_ACTIVATION_REQUEST",
      message: "Activation credential, a 6-128 character password, and request ID are required.",
      data: null,
      meta: {},
    });
    return;
  }
  try {
    const result = await activateUser(activationToken, password, requestId);
    response.status(201).json({
      status: "success",
      message: "Password reset completed. Sign in with the new password.",
      data: result,
      meta: {},
    });
  } catch (error) {
    sendError(response, error, "Account activation failed.");
  }
});

router.get("/auth/me", requireLocalAuth, async (request: Request, response: Response) => {
  try {
    const principal = getLocalSessionPrincipal(request);
    const [user, authorization] = await Promise.all([
      getAuthenticatedUser(principal),
      getAuthorizationStatus(principal),
    ]);
    response.json({
      status: "success",
      message: "Current user loaded.",
      data: { user, authorization },
      meta: {},
    });
  } catch (error) {
    sendError(response, error, "Local session is unavailable.");
  }
});

router.get(
  "/auth/authorization-status",
  requireLocalAuth,
  async (request: Request, response: Response) => {
    try {
      const principal = getLocalSessionPrincipal(request);
      response.json({
        status: "success",
        message: "Authorization status loaded.",
        data: await getAuthorizationStatus(principal),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Authorization status is unavailable.");
    }
  }
);

router.post(
  "/auth/password",
  requireLocalAuth,
  async (request: Request, response: Response) => {
    const { currentPassword, newPassword } = request.body ?? {};
    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      newPassword.length < 6 ||
      newPassword.length > 128
    ) {
      response.status(400).json({
        status: "error",
        code: "INVALID_PASSWORD_CHANGE",
        message: "Current password and a 6-128 character new password are required.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      const principal = getLocalSessionPrincipal(request);
      response.json({
        status: "success",
        message: "Password changed locally.",
        data: await changePassword(principal, currentPassword, newPassword),
        meta: { cloudAcknowledged: false },
      });
    } catch (error) {
      sendError(response, error, "Password change failed.");
    }
  }
);

router.post("/auth/logout", async (request: Request, response: Response) => {
  try {
    await revokeLocalSession(getLocalSessionPrincipal(request));
  } catch (error) {
    if (!(error instanceof AuthError) || error.code !== "UNAUTHORIZED") {
      clearLocalSessionCookie(response);
      sendError(response, error, "Local logout is unavailable.");
      return;
    }
  }
  clearLocalSessionCookie(response);
  response.json({
    status: "success",
    message: "Logged out.",
    data: { loggedOut: true },
    meta: {},
  });
});

router.post("/auth/register", (_request: Request, response: Response) => {
  response.status(410).json({
    status: "error",
    code: "PUBLIC_REGISTRATION_DISABLED",
    message: "Public registration is disabled. Use a Cloud-issued activation credential.",
    data: null,
    meta: {},
  });
});

export default router;
