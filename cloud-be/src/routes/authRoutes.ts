import { Request, Response, Router } from "express";
import {
  AuthError,
  authenticateUser,
  claimActivation,
  changeCloudPassword,
  claimDeviceEnrollment,
  CloudPrincipal,
  createAuthorizationSnapshot,
  createUser,
  getInstallationStatus,
  issueDeviceEnrollmentCode,
  listUsers,
  resetUserPassword,
  updateUser,
  provisionDeviceWithSecret,
} from "../services/authService";
import {
  clearCloudSessionCookie,
  cloudSessionCookie,
  revokeCloudSession,
  requireLocalDeviceAuth,
  requireCloudAuth,
  requireCloudPermission,
} from "../middleware/auth";

const router = Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const getRouteParam = (request: Request, key: string): string => {
  const value = request.params[key];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
};

const sendError = (response: Response, error: unknown, fallback: string): void => {
  const authError =
    error instanceof AuthError
      ? error
      : new AuthError("AUTH_UNAVAILABLE", fallback, 503);
  if (!(error instanceof AuthError)) {
    console.error(
      `[Auth] Request failed (${error instanceof Error ? error.name : "unknown"}).`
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

const getPrincipal = (request: Request): CloudPrincipal => {
  if (!request.cloudPrincipal) {
    throw new AuthError(
      "UNAUTHORIZED",
      "A Cloud administrator session is required.",
      401
    );
  }
  return request.cloudPrincipal;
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
    if (!result) {
      response.status(401).json({
        status: "error",
        code: "INVALID_CREDENTIALS",
        message: "Administrator credentials are invalid.",
        data: null,
        meta: {},
      });
      return;
    }
    cloudSessionCookie(result.token, response);
    response.json({
      status: "success",
      message: "Login successful.",
      data: { user: result.user },
      meta: {},
    });
  } catch (error) {
    sendError(response, error, "Cloud login is unavailable.");
  }
});

router.post("/auth/logout", async (request: Request, response: Response) => {
  try {
    await revokeCloudSession(request);
    clearCloudSessionCookie(response);
    response.json({
      status: "success",
      message: "Logged out.",
      data: { loggedOut: true },
      meta: {},
    });
  } catch (error) {
    clearCloudSessionCookie(response);
    sendError(response, error, "Cloud logout is unavailable.");
  }
});

router.get(
  "/auth/me",
  requireCloudAuth,
  (request: Request, response: Response) => {
    response.json({
      status: "success",
      message: "Current administrator loaded.",
      data: { user: request.cloudPrincipal },
      meta: {},
    });
  }
);

router.post(
  "/auth/password",
  requireCloudAuth,
  async (request: Request, response: Response) => {
    const { currentPassword, newPassword, confirmationPassword } =
      request.body ?? {};
    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      typeof confirmationPassword !== "string"
    ) {
      response.status(400).json({
        status: "error",
        code: "INVALID_PASSWORD_REQUEST",
        message: "Password lama, password baru, dan konfirmasi wajib diisi.",
        data: null,
        meta: {},
      });
      return;
    }
    if (newPassword !== confirmationPassword) {
      response.status(400).json({
        status: "error",
        code: "PASSWORD_CONFIRMATION_MISMATCH",
        message: "Konfirmasi password baru tidak sama.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      const result = await changeCloudPassword(
        getPrincipal(request),
        currentPassword,
        newPassword
      );
      clearCloudSessionCookie(response);
      response.json({
        status: "success",
        message: "Password berhasil diubah. Silakan login kembali.",
        data: result,
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Password Cloud tidak dapat diubah.");
    }
  }
);

router.get(
  "/auth/users",
  requireCloudAuth,
  requireCloudPermission("users:manage"),
  async (_request: Request, response: Response) => {
    try {
      response.json({
        status: "success",
        message: "Users loaded.",
        data: await listUsers(),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "User list is unavailable.");
    }
  }
);

router.post(
  "/auth/users",
  requireCloudAuth,
  requireCloudPermission("users:manage"),
  async (request: Request, response: Response) => {
    try {
      const { name, email, role, permissions, password } = request.body ?? {};
      const user = await createUser(getPrincipal(request), {
        name,
        email,
        role,
        permissions,
        password,
      });
      response.status(201).json({
        status: "success",
        message: "User created and activated.",
        data: user,
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "User creation failed.");
    }
  }
);

router.patch(
  "/auth/users/:globalUserId",
  requireCloudAuth,
  requireCloudPermission("users:manage"),
  async (request: Request, response: Response) => {
    const globalUserId = getRouteParam(request, "globalUserId");
    if (!uuidPattern.test(globalUserId)) {
      response.status(400).json({
        status: "error",
        code: "INVALID_USER_ID",
        message: "User ID must be a UUID.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      const { name, email, role, permissions, isActive } = request.body ?? {};
      response.json({
        status: "success",
        message: "User updated.",
        data: await updateUser(getPrincipal(request), globalUserId, {
          name,
          email,
          role,
          permissions,
          isActive,
        }),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "User update failed.");
    }
  }
);

router.post(
  "/auth/users/:globalUserId/activation",
  requireCloudAuth,
  requireCloudPermission("users:manage"),
  async (request: Request, response: Response) => {
    const globalUserId = getRouteParam(request, "globalUserId");
    if (!uuidPattern.test(globalUserId)) {
      response.status(400).json({
        status: "error",
        code: "INVALID_USER_ID",
        message: "User ID must be a UUID.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      response.status(201).json({
        status: "success",
        message: "One-time employee activation credential issued.",
        data: await resetUserPassword(getPrincipal(request), globalUserId),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Activation credential could not be issued.");
    }
  }
);

router.post(
  "/auth/users/:globalUserId/password-reset",
  requireCloudAuth,
  requireCloudPermission("users:manage"),
  async (request: Request, response: Response) => {
    const globalUserId = getRouteParam(request, "globalUserId");
    if (!uuidPattern.test(globalUserId)) {
      response.status(400).json({
        status: "error",
        code: "INVALID_USER_ID",
        message: "User ID must be a UUID.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      response.status(201).json({
        status: "success",
        message: "Password reset activation credential issued.",
        data: await resetUserPassword(getPrincipal(request), globalUserId),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Password reset could not be initiated.");
    }
  }
);

router.get(
  "/auth/installation",
  requireCloudAuth,
  requireCloudPermission("users:manage"),
  async (_request: Request, response: Response) => {
    try {
      response.json({
        status: "success",
        message: "Local installation status loaded.",
        data: await getInstallationStatus(),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Local installation status is unavailable.");
    }
  }
);

router.post(
  "/auth/devices/enrollment",
  requireCloudAuth,
  requireCloudPermission("users:manage"),
  async (_request: Request, response: Response) => {
    try {
      response.status(201).json({
        status: "success",
        message: "Local device enrollment code issued.",
        data: await issueDeviceEnrollmentCode(),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Device enrollment code could not be issued.");
    }
  }
);

router.post(
  "/auth/devices/claim",
  async (request: Request, response: Response) => {
    const { enrollmentCode, requestId, publicKey, label } = request.body ?? {};
    if (
      typeof enrollmentCode !== "string" ||
      typeof requestId !== "string" ||
      !uuidPattern.test(requestId) ||
      typeof publicKey !== "string" ||
      publicKey.length > 8_000 ||
      typeof label !== "string" ||
      label.length > 100
    ) {
      response.status(400).json({
        status: "error",
        code: "INVALID_DEVICE_ENROLLMENT",
        message: "Enrollment code, request ID, public key, and device label are required.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      response.status(201).json({
        status: "success",
        message: "Local device enrolled.",
        data: await claimDeviceEnrollment(
          enrollmentCode,
          requestId,
          publicKey,
          label
        ),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Local device enrollment failed.");
    }
  }
);

router.post(
  "/auth/devices/provision",
  async (request: Request, response: Response) => {
    const { requestId, publicKey, label } = request.body ?? {};
    if (
      typeof requestId !== "string" ||
      !uuidPattern.test(requestId) ||
      typeof publicKey !== "string" ||
      publicKey.length > 8_000 ||
      typeof label !== "string" ||
      label.length > 100
    ) {
      response.status(400).json({
        status: "error",
        code: "INVALID_DEVICE_ENROLLMENT",
        message: "Request ID, public key, and device label are required.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      response.status(201).json({
        status: "success",
        message: "Local device provisioned.",
        data: await provisionDeviceWithSecret(
          request.header("x-local-device-provisioning-secret") ?? "",
          requestId,
          publicKey,
          label
        ),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Local device provisioning failed.");
    }
  }
);

router.post(
  "/auth/activations/claim",
  requireLocalDeviceAuth,
  async (request: Request, response: Response) => {
    const { activationToken, requestId } = request.body ?? {};
    if (
      typeof activationToken !== "string" ||
      activationToken.length < 40 ||
      activationToken.length > 128 ||
      typeof requestId !== "string" ||
      !uuidPattern.test(requestId)
    ) {
      response.status(400).json({
        status: "error",
        code: "INVALID_ACTIVATION_REQUEST",
        message: "Activation credential and request ID are required.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      response.json({
        status: "success",
        message: "Activation credential validated.",
        data: await claimActivation(activationToken, requestId),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Activation credential is invalid.");
    }
  }
);

router.post(
  "/auth/authorization-sync",
  requireLocalDeviceAuth,
  async (_request: Request, response: Response) => {
    try {
      response.json({
        status: "success",
        message: "Authorization snapshot issued.",
        data: await createAuthorizationSnapshot(),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Authorization synchronization failed.");
    }
  }
);

router.post("/auth/register", (_request: Request, response: Response) => {
  response.status(410).json({
    status: "error",
    code: "PUBLIC_REGISTRATION_DISABLED",
    message: "Public registration is disabled.",
    data: null,
    meta: {},
  });
});

export default router;
