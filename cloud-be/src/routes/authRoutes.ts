import { Request, Response, Router } from "express";
import {
  AuthError,
  authenticateUser,
  claimActivation,
  claimDeviceEnrollment,
  CloudPrincipal,
  createAuthorizationSnapshot,
  createUser,
  issueDeviceEnrollment,
  listBranches,
  listDevices,
  listUsers,
  resetUserPassword,
  revokeDevice,
  updateUser,
} from "../services/authService";
import {
  clearCloudSessionCookie,
  cloudSessionCookie,
  revokeCloudSession,
  requireCloudAuth,
  requireCloudPermission,
  requireSyncNode,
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
    console.error(`[Auth] Request failed (${error instanceof Error ? error.name : "unknown"}).`);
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
    throw new AuthError("UNAUTHORIZED", "A Cloud administrator session is required.", 401);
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

router.get("/auth/me", requireCloudAuth, (request: Request, response: Response) => {
  response.json({
    status: "success",
    message: "Current administrator loaded.",
    data: { user: request.cloudPrincipal },
    meta: {},
  });
});

router.get(
  "/auth/branches",
  requireCloudAuth,
  requireCloudPermission("users:manage"),
  async (request: Request, response: Response) => {
    try {
      response.json({
        status: "success",
        message: "Branches loaded.",
        data: await listBranches(getPrincipal(request)),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Branch list is unavailable.");
    }
  }
);

router.get(
  "/auth/users",
  requireCloudAuth,
  requireCloudPermission("users:manage"),
  async (request: Request, response: Response) => {
    try {
      response.json({
        status: "success",
        message: "Users loaded.",
        data: await listUsers(getPrincipal(request)),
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
      const { name, email, role, permissions, branchIds, activationBranchId } =
        request.body ?? {};
      response.status(201).json({
        status: "success",
        message: "User created. Share the one-time activation credential securely.",
        data: await createUser(getPrincipal(request), {
          name,
          email,
          role,
          permissions,
          branchIds,
          activationBranchId,
        }),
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
      const { name, email, role, permissions, branchIds, isActive } =
        request.body ?? {};
      response.json({
        status: "success",
        message: "User updated.",
        data: await updateUser(getPrincipal(request), globalUserId, {
          name,
          email,
          role,
          permissions,
          branchIds,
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
    const { branchId } = request.body ?? {};
    if (!uuidPattern.test(globalUserId) || typeof branchId !== "string" || !uuidPattern.test(branchId)) {
      response.status(400).json({
        status: "error",
        code: "INVALID_ACTIVATION_REQUEST",
        message: "User and branch IDs must be UUIDs.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      response.status(201).json({
        status: "success",
        message: "One-time activation credential issued.",
        data: await resetUserPassword(getPrincipal(request), globalUserId, branchId),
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
    const { branchId } = request.body ?? {};
    if (!uuidPattern.test(globalUserId) || typeof branchId !== "string" || !uuidPattern.test(branchId)) {
      response.status(400).json({
        status: "error",
        code: "INVALID_RESET_REQUEST",
        message: "User and branch IDs must be UUIDs.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      response.status(201).json({
        status: "success",
        message: "Password reset activation credential issued.",
        data: await resetUserPassword(getPrincipal(request), globalUserId, branchId),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Password reset could not be initiated.");
    }
  }
);

router.post(
  "/auth/devices/enrollment",
  requireCloudAuth,
  requireCloudPermission("devices:manage"),
  async (request: Request, response: Response) => {
    const { branchId } = request.body ?? {};
    if (typeof branchId !== "string" || !uuidPattern.test(branchId)) {
      response.status(400).json({
        status: "error",
        code: "INVALID_BRANCH_ID",
        message: "Branch ID must be a UUID.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      response.status(201).json({
        status: "success",
        message: "One-time device enrollment code issued.",
        data: await issueDeviceEnrollment(getPrincipal(request), branchId),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Device enrollment code could not be issued.");
    }
  }
);

router.get(
  "/auth/devices",
  requireCloudAuth,
  requireCloudPermission("devices:manage"),
  async (request: Request, response: Response) => {
    try {
      response.json({
        status: "success",
        message: "Devices loaded.",
        data: await listDevices(getPrincipal(request)),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Device list is unavailable.");
    }
  }
);

router.post(
  "/auth/devices/:deviceId/revoke",
  requireCloudAuth,
  requireCloudPermission("devices:manage"),
  async (request: Request, response: Response) => {
    const deviceId = getRouteParam(request, "deviceId");
    if (!uuidPattern.test(deviceId)) {
      response.status(400).json({
        status: "error",
        code: "INVALID_DEVICE_ID",
        message: "Device ID must be a UUID.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      response.json({
        status: "success",
        message: "Device revoked. The Local backend will apply revocation on its next authorization sync.",
        data: await revokeDevice(getPrincipal(request), deviceId),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Device revocation failed.");
    }
  }
);

router.post(
  "/auth/activations/claim",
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
  "/auth/devices/claim",
  async (request: Request, response: Response) => {
    const { enrollmentCode, label, requestId, publicKey } = request.body ?? {};
    if (
      typeof enrollmentCode !== "string" ||
      enrollmentCode.length < 40 ||
      enrollmentCode.length > 128 ||
      typeof label !== "string" ||
      typeof requestId !== "string" ||
      !uuidPattern.test(requestId) ||
      typeof publicKey !== "string"
    ) {
      response.status(400).json({
        status: "error",
        code: "INVALID_DEVICE_ENROLLMENT",
        message: "Enrollment code, device label, request ID, and public key are required.",
        data: null,
        meta: {},
      });
      return;
    }
    try {
      response.json({
        status: "success",
        message: "Device enrollment validated.",
        data: await claimDeviceEnrollment(enrollmentCode, label, requestId, publicKey),
        meta: {},
      });
    } catch (error) {
      sendError(response, error, "Device enrollment is invalid.");
    }
  }
);

router.post(
  "/auth/authorization-sync",
  requireSyncNode,
  async (request: Request, response: Response) => {
    try {
      response.json({
        status: "success",
        message: "Authorization snapshot issued.",
        data: await createAuthorizationSnapshot(request.syncNodeId!),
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
