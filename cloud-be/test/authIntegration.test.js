const assert = require("node:assert/strict");
const {
  randomUUID,
  generateKeyPairSync,
  createHash,
  createPublicKey,
} = require("node:crypto");
const express = require("express");
const jwt = require("jsonwebtoken");
const { test } = require("node:test");

const expectedDatabase = "api_relay_cloud_auth_test";
const runIntegration = process.env.RUN_AUTH_INTEGRATION_TESTS === "1";
if (runIntegration && process.env.PGDATABASE !== expectedDatabase) {
  throw new Error(
    `Refusing Cloud auth integration tests outside ${expectedDatabase}.`
  );
}

const integrationOptions = runIntegration ? {} : {
  skip: "Set RUN_AUTH_INTEGRATION_TESTS=1 and PGDATABASE=api_relay_cloud_auth_test.",
};

const { createDatabasePool } = require("./helpers/databasePool");
const pool = createDatabasePool();
const { prisma } = require("../dist/cloud-be/src/db/prisma");
const { initializeDatabase } = require("../dist/cloud-be/src/db/initializeDatabase");
const {
  authenticateSyncNode,
  claimActivation,
  claimDeviceEnrollment,
  createAuthorizationSnapshot,
  createUser,
  issueDeviceEnrollment,
  issueCloudSession,
  listDevices,
  resetUserPassword,
  updateUser,
} = require("../dist/cloud-be/src/services/authService");
const authRoutes = require("../dist/cloud-be/src/routes/authRoutes").default;

const permissions = ["relay:control", "transaction:resolve"];
const errorCode = async (promise, code) =>
  assert.rejects(promise, (error) => error?.code === code);

test("Cloud authentication, activation, reset, and device lifecycle", integrationOptions, async () => {
  await initializeDatabase();

  const organizationId = randomUUID();
  const branchId = randomUUID();
  const otherBranchId = randomUUID();
  const adminGlobalId = randomUUID();
  const adminEmail = `admin-${randomUUID()}@example.invalid`;
  const adminPassword = "test-cloud-admin-password";
  const adminHash = await require("bcryptjs").hash(adminPassword, 4);
  let server;

  try {
    await pool.query(
      "INSERT INTO organizations (id, name) VALUES ($1, 'Auth integration organization')",
      [organizationId]
    );
    await pool.query(
      `INSERT INTO branches (id, organization_id, code, name, business_timezone)
       VALUES ($1, $2, 'auth-a', 'Auth branch A', 'Asia/Makassar'),
              ($3, $2, 'auth-b', 'Auth branch B', 'Asia/Makassar')`,
      [branchId, organizationId, otherBranchId]
    );
    const adminRow = await pool.query(
      `INSERT INTO app_users (
         global_user_id, organization_id, name, email, password_hash, role,
         is_active
       ) VALUES ($1, $2, 'Test administrator', $3, $4, 'admin', TRUE)
       RETURNING id`,
      [adminGlobalId, organizationId, adminEmail, adminHash]
    );
    const principal = {
      id: String(adminRow.rows[0].id),
      globalUserId: adminGlobalId,
      organizationId,
      name: "Test administrator",
      email: adminEmail,
      role: "admin",
      authEpoch: 0,
      isActive: true,
    };

    const app = express();
    app.use(express.json());
    app.use("/api", authRoutes);
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}/api`;
    const login = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    assert.equal(login.status, 200, await login.clone().text());
    const cookie = login.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookie?.startsWith("cloud_session="));
    const loginClaims = jwt.verify(
      decodeURIComponent(cookie.slice("cloud_session=".length)),
      process.env.JWT_SECRET,
      {
        algorithms: ["HS256"],
        issuer: "api-relay-cloud",
        audience: "cloud-fe",
      }
    );
    assert.equal(loginClaims.sessionEpoch, 0);

    const unauthenticatedDevices = await fetch(`${baseUrl}/auth/devices`);
    assert.equal(unauthenticatedDevices.status, 401);
    const authenticatedDevices = await fetch(`${baseUrl}/auth/devices`, {
      headers: { cookie },
    });
    assert.equal(authenticatedDevices.status, 200);

    const createCashier = async (suffix) => {
      const created = await createUser(principal, {
        name: `Cashier ${suffix}`,
        email: `cashier-${suffix}-${randomUUID()}@example.invalid`,
        role: "employee",
        permissions,
        branchIds: [branchId],
        activationBranchId: branchId,
      });
      return created;
    };

    const cashier = await createCashier("activation");
    const employeeRow = await pool.query(
      `SELECT * FROM app_users WHERE global_user_id = $1`,
      [cashier.id]
    );
    const employeeCookie = `cloud_session=${issueCloudSession(employeeRow.rows[0])}`;
    const employeeAccess = await fetch(`${baseUrl}/auth/devices`, {
      headers: { cookie: employeeCookie },
    });
    assert.equal(employeeAccess.status, 401);

    const cloudCredential = await pool.query(
      `SELECT password_hash, activation_status
       FROM app_users WHERE global_user_id = $1`,
      [cashier.id]
    );
    assert.equal(cloudCredential.rows[0].password_hash, null);
    assert.equal(cloudCredential.rows[0].activation_status, "pending");
    await errorCode(
      claimActivation("invalid-activation-token".padEnd(40, "x"), randomUUID()),
      "ACTIVATION_INVALID"
    );

    const activationRequestId = randomUUID();
    const [activationOne, activationRetry] = await Promise.all([
      claimActivation(cashier.activationToken, activationRequestId),
      claimActivation(cashier.activationToken, activationRequestId),
    ]);
    assert.ok(activationOne.grantToken);
    assert.ok(activationRetry.grantToken);
    assert.equal(activationOne.activationToken, undefined);
    await errorCode(
      claimActivation(cashier.activationToken, randomUUID()),
      "ACTIVATION_ALREADY_USED"
    );

    const signingPrivateKey = Buffer.from(
      process.env.CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64,
      "base64"
    ).toString("utf8");
    const signingPublicKey = createPublicKey(signingPrivateKey)
      .export({ type: "spki", format: "pem" });
    const claims = jwt.verify(activationOne.grantToken, signingPublicKey, {
      algorithms: ["RS256"],
      issuer: "api-relay-cloud-auth",
      audience: "local-auth-activation",
    });
    assert.equal(claims.globalUserId, cashier.id);
    assert.equal(claims.branchId, branchId);
    assert.equal(claims.active, true);

    const expiredUser = await createCashier("expired");
    const expiredTokenUpdate = await prisma.userActivationToken.updateMany({
      where: { globalUserId: expiredUser.id, consumedAt: null },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    assert.equal(expiredTokenUpdate.count, 1);
    const expiredToken = await prisma.userActivationToken.findFirstOrThrow({
      where: { globalUserId: expiredUser.id },
      select: { expiresAt: true, consumedAt: true },
    });
    assert.ok(expiredToken.expiresAt.getTime() < Date.now());
    assert.equal(expiredToken.consumedAt, null);
    await errorCode(
      claimActivation(expiredUser.activationToken, randomUUID()),
      "ACTIVATION_EXPIRED"
    );

    const deactivatedUser = await createCashier("deactivated");
    await updateUser(principal, deactivatedUser.id, {
      name: "Deactivated cashier",
      email: deactivatedUser.email,
      role: "employee",
      permissions,
      branchIds: [branchId],
      isActive: false,
    });
    await errorCode(
      claimActivation(deactivatedUser.activationToken, randomUUID()),
      "USER_REVOKED"
    );

    const resetUser = await createCashier("reset");
    await claimActivation(resetUser.activationToken, randomUUID());
    await errorCode(
      resetUserPassword(principal, resetUser.id, otherBranchId),
      "INVALID_BRANCHES"
    );
    const reset = await resetUserPassword(principal, resetUser.id, branchId);
    const resetAudit = await pool.query(
      `SELECT action FROM auth_audit_log
       WHERE subject_global_user_id = $1 AND action = 'user.password_reset_issued'`,
      [resetUser.id]
    );
    assert.equal(resetAudit.rowCount, 1);
    const resetRequestId = randomUUID();
    const resetClaim = await claimActivation(reset.activationToken, resetRequestId);
    assert.ok(resetClaim.grantToken);
    await errorCode(
      claimActivation(reset.activationToken, randomUUID()),
      "ACTIVATION_ALREADY_USED"
    );
    const resetCloudVerifier = await pool.query(
      "SELECT password_hash FROM app_users WHERE global_user_id = $1",
      [resetUser.id]
    );
    assert.equal(resetCloudVerifier.rows[0].password_hash, null);

    const invalidDeviceCode = await issueDeviceEnrollment(principal, branchId);
    const deviceKeys = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    const deviceRequestId = randomUUID();
    await errorCode(
      claimDeviceEnrollment(
        "invalid-device-enrollment-code".padEnd(40, "x"),
        "Test device",
        deviceRequestId,
        deviceKeys.publicKey
      ),
      "ENROLLMENT_INVALID"
    );
    const enrollment = await claimDeviceEnrollment(
      invalidDeviceCode.enrollmentCode,
      "Test device",
      deviceRequestId,
      deviceKeys.publicKey
    );
    const enrollmentRetry = await claimDeviceEnrollment(
      invalidDeviceCode.enrollmentCode,
      "Test device",
      deviceRequestId,
      deviceKeys.publicKey
    );
    assert.equal(enrollmentRetry.deviceId, enrollment.deviceId);
    await errorCode(
      claimDeviceEnrollment(
        invalidDeviceCode.enrollmentCode,
        "Test device",
        randomUUID(),
        deviceKeys.publicKey
      ),
      "ENROLLMENT_ALREADY_USED"
    );

    const expiredEnrollment = await issueDeviceEnrollment(principal, branchId);
    const expiredEnrollmentUpdate = await prisma.deviceEnrollment.updateMany({
      where: {
        codeDigest: createHash("sha256")
          .update(expiredEnrollment.enrollmentCode)
          .digest(),
      },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    assert.equal(expiredEnrollmentUpdate.count, 1);
    await errorCode(
      claimDeviceEnrollment(
        expiredEnrollment.enrollmentCode,
        "Expired device",
        randomUUID(),
        deviceKeys.publicKey
      ),
      "ENROLLMENT_EXPIRED"
    );

    const devicesResponse = await fetch(`${baseUrl}/auth/devices`, {
      headers: { cookie },
    });
    assert.equal(devicesResponse.status, 200);
    const deviceList = await devicesResponse.json();
    assert.ok(deviceList.data.some((device) => device.id === enrollment.deviceId));

    const revokeResponse = await fetch(
      `${baseUrl}/auth/devices/${enrollment.deviceId}/revoke`,
      { method: "POST", headers: { cookie } }
    );
    assert.equal(revokeResponse.status, 200);
    const signedAssertion = jwt.sign(
      {
        organizationId,
        branchId,
        deviceId: enrollment.deviceId,
      },
      deviceKeys.privateKey,
      {
        algorithm: "RS256",
        subject: enrollment.syncNodeId,
        issuer: `sync-node:${enrollment.syncNodeId}`,
        audience: "cloud-auth-sync",
        expiresIn: "120s",
      }
    );
    const nodeAuthorization = await authenticateSyncNode(signedAssertion);
    assert.equal(nodeAuthorization.deviceActive, false);
    const revokedSnapshot = await createAuthorizationSnapshot(enrollment.syncNodeId);
    const revokedClaims = jwt.verify(revokedSnapshot.signedSnapshot, signingPublicKey, {
      algorithms: ["RS256"],
      issuer: "api-relay-cloud-auth",
      audience: `local-auth:${enrollment.syncNodeId}`,
    });
    assert.equal(revokedClaims.deviceActive, false);
    assert.deepEqual(revokedClaims.users, []);
    assert.equal((await listDevices(principal)).find((device) => device.id === enrollment.deviceId).status, "revoked");

    const secondBranchEnrollment = await issueDeviceEnrollment(principal, otherBranchId);
    const secondDevice = await claimDeviceEnrollment(
      secondBranchEnrollment.enrollmentCode,
      "Branch B device",
      randomUUID(),
      deviceKeys.publicKey
    );
    assert.equal(secondDevice.branchId, otherBranchId);
    const audit = await pool.query(
      `SELECT count(*)::int AS count FROM auth_audit_log
       WHERE organization_id = $1 AND action = 'device.revoked'
         AND metadata->>'deviceId' = $2`,
      [organizationId, enrollment.deviceId]
    );
    assert.equal(audit.rows[0].count, 1);

    const logout = await fetch(`${baseUrl}/auth/logout`, {
      method: "POST",
      headers: { cookie },
    });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get("set-cookie") || "", /Max-Age=0/);
    const replayedSession = await fetch(`${baseUrl}/auth/devices`, {
      headers: { cookie },
    });
    assert.equal(replayedSession.status, 401);

    const relogin = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    });
    assert.equal(relogin.status, 200);
    const refreshedCookie = relogin.headers.get("set-cookie")?.split(";")[0];
    assert.ok(refreshedCookie?.startsWith("cloud_session="));
    const refreshedAccess = await fetch(`${baseUrl}/auth/devices`, {
      headers: { cookie: refreshedCookie },
    });
    assert.equal(refreshedAccess.status, 200);
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.query(
      "DELETE FROM auth_audit_log WHERE organization_id = $1",
      [organizationId]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM user_activation_tokens WHERE organization_id = $1",
      [organizationId]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM user_change_log WHERE organization_id = $1",
      [organizationId]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM device_enrollments WHERE branch_id = ANY($1::uuid[])",
      [[branchId, otherBranchId]]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM sync_node_keys WHERE sync_node_id IN (SELECT id FROM sync_nodes WHERE branch_id = ANY($1::uuid[]))",
      [[branchId, otherBranchId]]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM sync_nodes WHERE branch_id = ANY($1::uuid[])",
      [[branchId, otherBranchId]]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM cashier_devices WHERE branch_id = ANY($1::uuid[])",
      [[branchId, otherBranchId]]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM user_branch_grants WHERE organization_id = $1",
      [organizationId]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM app_users WHERE organization_id = $1",
      [organizationId]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM branches WHERE organization_id = $1",
      [organizationId]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM organizations WHERE id = $1",
      [organizationId]
    ).catch(() => undefined);
    await pool.end();
  }
});
