const assert = require("node:assert/strict");
const {
  randomUUID,
  generateKeyPairSync,
  createHash,
  createPublicKey,
} = require("node:crypto");
const { spawnSync } = require("node:child_process");
const express = require("express");
const jwt = require("jsonwebtoken");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");
const { test } = require("node:test");
const dotenv = require("dotenv");

const expectedDatabase = "api_relay_cloud_auth_test";
const runIntegration = process.env.RUN_AUTH_INTEGRATION_TESTS === "1";
if (runIntegration && process.env.PGDATABASE !== expectedDatabase) {
  throw new Error(
    `Refusing Cloud auth integration tests outside ${expectedDatabase}.`
  );
}
if (runIntegration && !/^[a-z][a-z0-9_]*$/.test(process.env.PGSCHEMA || "")) {
  throw new Error("Cloud auth integration tests require an isolated PGSCHEMA.");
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
  process.env.LOCAL_CLOUD_SHARED_SECRET =
    "test-only-sync-secret-with-at-least-32-bytes";
  await initializeDatabase();

  const organizationId = randomUUID();
  const branchId = randomUUID();
  const otherBranchId = randomUUID();
  const adminGlobalId = randomUUID();
  const adminEmail = `admin-${randomUUID()}@example.invalid`;
  const adminPassword = "test-cloud-admin-password";
  const bootstrapOrganizationId = randomUUID();
  const bootstrapBranchId = randomUUID();
  const bootstrapGlobalUserId = randomUUID();
  const bootstrapAdminEmail = `bootstrap-${randomUUID()}@example.invalid`;
  const bootstrapAdminPassword = "test-cloud-bootstrap-password";
  const bootstrapAdminHash = await require("argon2").hash(
    bootstrapAdminPassword,
    { type: require("argon2").argon2id }
  );
  let bootstrapAdminId = null;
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

    const bootstrapAdmin = await pool.query(
      `INSERT INTO app_users (name, email, password_hash, role, is_active)
       VALUES ('Bootstrap administrator', $1, $2, 'admin', TRUE)
       RETURNING id`,
      [bootstrapAdminEmail, bootstrapAdminHash]
    );
    bootstrapAdminId = bootstrapAdmin.rows[0].id;
    const runBootstrap = () => {
      const result = spawnSync(
        process.execPath,
        [
          path.resolve(__dirname, "../node_modules/ts-node/dist/bin.js"),
          "src/scripts/bootstrapOrganization.ts",
        ],
        {
          cwd: path.resolve(__dirname, ".."),
          env: {
            ...process.env,
            NODE_ENV: "test",
            PGHOST: "127.0.0.1",
            PGDATABASE: expectedDatabase,
            CLOUD_BOOTSTRAP_ORGANIZATION_ID: bootstrapOrganizationId,
            CLOUD_BOOTSTRAP_BRANCH_ID: bootstrapBranchId,
            CLOUD_BOOTSTRAP_ADMIN_GLOBAL_USER_ID: bootstrapGlobalUserId,
            CLOUD_BOOTSTRAP_ORGANIZATION_NAME: "Isolated bootstrap test",
            CLOUD_BOOTSTRAP_BRANCH_CODE: "bootstrap-test",
            CLOUD_BOOTSTRAP_BRANCH_NAME: "Bootstrap test branch",
            CLOUD_BOOTSTRAP_ADMIN_EMAIL: bootstrapAdminEmail,
            BUSINESS_TIMEZONE: "Asia/Makassar",
          },
          encoding: "utf8",
          timeout: 30_000,
        }
      );
      assert.equal(result.error, undefined, result.error?.message);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout.includes(bootstrapAdminPassword), false);
      assert.equal(result.stderr.includes(bootstrapAdminPassword), false);
    };
    runBootstrap();
    runBootstrap();
    const bootstrapAdminAfter = await pool.query(
      `SELECT global_user_id, organization_id, password_hash
       FROM app_users WHERE id = $1`,
      [bootstrapAdminId]
    );
    assert.equal(bootstrapAdminAfter.rowCount, 1);
    assert.equal(bootstrapAdminAfter.rows[0].global_user_id, bootstrapGlobalUserId);
    assert.equal(bootstrapAdminAfter.rows[0].organization_id, bootstrapOrganizationId);
    assert.equal(bootstrapAdminAfter.rows[0].password_hash, bootstrapAdminHash);
    assert.match(bootstrapAdminHash, /^\$argon2id\$/);
    assert.equal(
      await require("argon2").verify(
        bootstrapAdminAfter.rows[0].password_hash,
        bootstrapAdminPassword
      ),
      true
    );
    const bootstrapCounts = await pool.query(
      `SELECT
         (SELECT count(*)::int FROM organizations WHERE id = $1) AS organizations,
         (SELECT count(*)::int FROM branches WHERE id = $2) AS branches,
         (SELECT count(*)::int FROM app_users WHERE global_user_id = $3) AS admins`,
      [bootstrapOrganizationId, bootstrapBranchId, bootstrapGlobalUserId]
    );
    assert.deepEqual(bootstrapCounts.rows[0], {
      organizations: 1,
      branches: 1,
      admins: 1,
    });
    const bootstrapGrant = await prisma.userBranchGrant.findUniqueOrThrow({
      where: {
        globalUserId_branchId: {
          globalUserId: bootstrapGlobalUserId,
          branchId: bootstrapBranchId,
        },
      },
    });
    assert.equal(bootstrapGrant.organizationId, bootstrapOrganizationId);
    assert.equal(bootstrapGrant.role, "admin");
    assert.deepEqual(bootstrapGrant.permissions, [
      "relay:control",
      "table:transfer",
      "transaction:resolve",
      "users:manage",
      "devices:manage",
      "pricing:manage",
      "reports:read",
    ]);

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
        password: "test-cashier-initial-password",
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
    assert.match(cloudCredential.rows[0].password_hash, /^\$argon2id\$/);
    assert.equal(cloudCredential.rows[0].activation_status, "active");
    await errorCode(
      claimActivation("invalid-activation-token".padEnd(40, "x"), randomUUID()),
      "ACTIVATION_INVALID"
    );

    const cashierReset = await resetUserPassword(
      principal,
      cashier.id,
      branchId
    );
    const activationRequestId = randomUUID();
    const [activationOne, activationRetry] = await Promise.all([
      claimActivation(cashierReset.activationToken, activationRequestId),
      claimActivation(cashierReset.activationToken, activationRequestId),
    ]);
    assert.ok(activationOne.grantToken);
    assert.ok(activationRetry.grantToken);
    assert.equal(activationOne.activationToken, undefined);
    await errorCode(
      claimActivation(cashierReset.activationToken, randomUUID()),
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
    assert.equal(claims.authEpoch, 2);
    assert.equal(claims.revision, 3);

    const expiredUser = await createCashier("expired");
    const expiredActivation = await resetUserPassword(
      principal,
      expiredUser.id,
      branchId
    );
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
      claimActivation(expiredActivation.activationToken, randomUUID()),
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
    const deactivatedActivation = await resetUserPassword(
      principal,
      deactivatedUser.id,
      branchId
    );
    await errorCode(
      claimActivation(deactivatedActivation.activationToken, randomUUID()),
      "USER_REVOKED"
    );

    const resetUser = await createCashier("reset");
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
    const resetChange = await pool.query(
      `SELECT revision, change_payload FROM user_change_log
       WHERE organization_id = $1 AND global_user_id = $2
         AND change_payload->>'action' = 'password_reset_issued'`,
      [organizationId, resetUser.id]
    );
    assert.equal(resetChange.rowCount, 1);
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
    assert.match(resetCloudVerifier.rows[0].password_hash, /^\$argon2id\$/);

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

    const syncedUserResponse = await fetch(`${baseUrl}/auth/users`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        name: "Synced cashier",
        email: `synced-${randomUUID()}@example.invalid`,
        role: "employee",
        permissions,
        branchIds: [otherBranchId],
        activationBranchId: otherBranchId,
        password: "test-synced-cashier-password",
      }),
    });
    assert.equal(syncedUserResponse.status, 201);
    const syncedUser = (await syncedUserResponse.json()).data;
    const listedUsersResponse = await fetch(`${baseUrl}/auth/users`, {
      headers: { cookie },
    });
    assert.equal(listedUsersResponse.status, 200);
    const listedUsers = (await listedUsersResponse.json()).data;
    const listedSyncedUser = listedUsers.find((user) => user.id === syncedUser.id);
    assert.ok(listedSyncedUser);
    assert.equal("passwordHash" in listedSyncedUser, false);
    assert.equal("passwordVerifier" in listedSyncedUser, false);

    const publicKey = createPublicKey(signingPrivateKey)
      .export({ type: "spki", format: "pem" });
    const decodeSnapshot = async () => {
      const snapshotResult = await createAuthorizationSnapshot(secondDevice.syncNodeId);
      return jwt.verify(snapshotResult.signedSnapshot, publicKey, {
        algorithms: ["RS256"],
        issuer: "api-relay-cloud-auth",
        audience: `local-auth:${secondDevice.syncNodeId}`,
      });
    };
    let syncedSnapshot = await decodeSnapshot();
    let syncedGrant = syncedSnapshot.users.find(
      (user) => user.globalUserId === syncedUser.id
    );
    assert.equal(syncedGrant.activated, true);
    assert.deepEqual(syncedGrant.permissions, permissions);
    assert.match(syncedGrant.initialPasswordVerifier, /^\$argon2id\$/);

    const permissionUpdate = await fetch(
      `${baseUrl}/auth/users/${syncedUser.id}`,
      {
        method: "PATCH",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          name: syncedUser.name,
          email: syncedUser.email,
          role: "employee",
          permissions: ["relay:control"],
          branchIds: [otherBranchId],
          isActive: true,
        }),
      }
    );
    assert.equal(permissionUpdate.status, 200);
    syncedSnapshot = await decodeSnapshot();
    syncedGrant = syncedSnapshot.users.find(
      (user) => user.globalUserId === syncedUser.id
    );
    assert.deepEqual(syncedGrant.permissions, ["relay:control"]);
    assert.ok(syncedGrant.revision > 1);

    const deactivation = await fetch(`${baseUrl}/auth/users/${syncedUser.id}`, {
      method: "PATCH",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        name: syncedUser.name,
        email: syncedUser.email,
        role: "employee",
        permissions: ["relay:control"],
        branchIds: [otherBranchId],
        isActive: false,
      }),
    });
    assert.equal(deactivation.status, 200);
    syncedSnapshot = await decodeSnapshot();
    syncedGrant = syncedSnapshot.users.find(
      (user) => user.globalUserId === syncedUser.id
    );
    assert.equal(syncedGrant.active, false);
    assert.ok(syncedGrant.revision > 1);

    const localDatabase = "api_relay_local_auth_test";
    const localSchema = `e2e_users_${randomUUID().replace(/-/g, "")}`;
    const localHost = "127.0.0.1";
    const localEnvironmentKeys = [
      "PGDATABASE",
      "PGSCHEMA",
      "PGOPTIONS",
      "CLOUD_API_URL",
      "LOCAL_JWT_SECRET",
      "LOCAL_DEVICE_ENCRYPTION_KEY",
      "CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64",
      "ARGON2_MEMORY_KIB",
      "ARGON2_TIME_COST",
      "ARGON2_PARALLELISM",
    ];
    const originalLocalEnvironment = Object.fromEntries(
      localEnvironmentKeys.map((key) => [key, process.env[key]])
    );
    const localAdminPool = new Pool({
      host: localHost,
      port: Number(process.env.PGPORT) || 5432,
      database: localDatabase,
      user: process.env.PGUSER || process.env.USER,
      password: process.env.PGPASSWORD || undefined,
    });
    let localPool;
    let localPrisma;
    let localSchemaCreated = false;
    const originalFetch = global.fetch;
    try {
      const localIdentity = await localAdminPool.query(
        "SELECT current_database() AS database, inet_server_addr()::text AS address"
      );
      if (
        localIdentity.rows[0].database !== localDatabase ||
        localIdentity.rows[0].address.split("/")[0] !== localHost
      ) {
        throw new Error("Local user-sync test database identity mismatch.");
      }
      if (
        (
          await localAdminPool.query(
            "SELECT 1 FROM pg_namespace WHERE nspname = $1",
            [localSchema]
          )
        ).rowCount
      ) {
        throw new Error("Refusing to overwrite an existing Local user-sync test schema.");
      }
      await localAdminPool.query(`CREATE SCHEMA "${localSchema}"`);
      localSchemaCreated = true;
      await localAdminPool.query(
        `GRANT USAGE, CREATE ON SCHEMA "${localSchema}" TO api_relay_app`
      );
      process.env.PGDATABASE = localDatabase;
      process.env.PGSCHEMA = localSchema;
      process.env.PGOPTIONS = `-c search_path=${localSchema},public`;
      require("../../local-be/test/helpers/deployPrismaTestSchema")
        .deployPrismaTestSchema(localDatabase, localSchema);

      const localEnv = dotenv.parse(
        readFileSync(path.resolve(__dirname, "../../local-be/.env"))
      );
      for (const name of [
        "LOCAL_JWT_SECRET",
        "LOCAL_DEVICE_ENCRYPTION_KEY",
        "CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64",
      ]) {
        if (!localEnv[name]) {
          throw new Error(`Local user-sync integration requires ${name} in local-be/.env.`);
        }
        process.env[name] = localEnv[name];
      }
      const cloudOrigin = `http://127.0.0.1:${address.port}`;
      process.env.CLOUD_API_URL = cloudOrigin;
      localPool = new Pool({
        host: localHost,
        port: Number(process.env.PGPORT) || 5432,
        database: localDatabase,
        user: process.env.PGUSER || process.env.USER,
        password: process.env.PGPASSWORD || undefined,
        options: process.env.PGOPTIONS,
      });
      ({ prisma: localPrisma } = require("../../local-be/dist/local-be/src/db/prisma"));
      const { initializeDatabase: initializeLocalDatabase } = require(
        "../../local-be/dist/local-be/src/db/initializeDatabase"
      );
      const {
        activateUser: activateLocalUser,
        authenticateUser: authenticateLocalUser,
        authorizeLocalAction,
        changePassword: changeLocalPassword,
        enrollDevice: enrollLocalDevice,
        synchronizeAuthorization,
        verifyLocalSession,
      } = require("../../local-be/dist/local-be/src/services/authService");
      await initializeLocalDatabase();

      const initialPassword = "test-cross-backend-password";
      const endToEndUserResponse = await fetch(`${baseUrl}/auth/users`, {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({
          name: "Cross-backend cashier",
          email: `cross-backend-${randomUUID()}@example.invalid`,
          role: "employee",
          permissions,
          branchIds: [otherBranchId],
          activationBranchId: otherBranchId,
          password: initialPassword,
        }),
      });
      assert.equal(endToEndUserResponse.status, 201);
      const endToEndUser = (await endToEndUserResponse.json()).data;
      const localEnrollment = await issueDeviceEnrollment(principal, otherBranchId);
      const localDevice = await enrollLocalDevice(
        localEnrollment.enrollmentCode,
        "Isolated user-sync device",
        randomUUID()
      );
      assert.equal(localDevice.branchId, otherBranchId);

      const localCloudRequests = [];
      global.fetch = async (input, init = {}) => {
        const url = String(input);
        if (url.startsWith(cloudOrigin)) {
          localCloudRequests.push({
            body: typeof init.body === "string" ? init.body : "",
          });
        }
        return originalFetch(input, init);
      };
      await synchronizeAuthorization();
      await synchronizeAuthorization();
      const mirrorCount = await localPool.query(
        "SELECT count(*)::int AS count FROM app_users WHERE global_user_id = $1",
        [endToEndUser.id]
      );
      assert.equal(mirrorCount.rows[0].count, 1);
      const localVerifier = await localPool.query(
        `SELECT c.password_verifier
         FROM local_user_credentials c
         JOIN app_users u ON u.id = c.app_user_id
         WHERE u.global_user_id = $1`,
        [endToEndUser.id]
      );
      assert.equal(localVerifier.rowCount, 1);
      assert.match(localVerifier.rows[0].password_verifier, /^\$argon2id\$/);
      const cloudVerifier = await prisma.appUser.findUniqueOrThrow({
        where: { globalUserId: endToEndUser.id },
        select: { passwordHash: true },
      });
      assert.equal(cloudVerifier.passwordHash, localVerifier.rows[0].password_verifier);
      const initialLogin = await authenticateLocalUser(
        endToEndUser.email,
        initialPassword
      );
      let localPrincipal = verifyLocalSession(initialLogin.token);
      assert.deepEqual(initialLogin.user.permissions, permissions);
      assert.equal(
        await authorizeLocalAction(localPrincipal, "transaction:resolve"),
        true
      );
      const selfChangedPassword = "test-cross-backend-profile-password";
      await changeLocalPassword(
        localPrincipal,
        initialPassword,
        selfChangedPassword
      );
      await synchronizeAuthorization();
      await errorCode(
        authenticateLocalUser(endToEndUser.email, initialPassword),
        "INVALID_CREDENTIALS"
      );
      assert.equal(
        (await authenticateLocalUser(endToEndUser.email, selfChangedPassword))
          .user.email,
        endToEndUser.email
      );

      await updateUser(principal, endToEndUser.id, {
        name: endToEndUser.name,
        email: endToEndUser.email,
        role: "employee",
        permissions: ["relay:control"],
        branchIds: [otherBranchId],
        isActive: true,
      });
      await synchronizeAuthorization();
      const changedLogin = await authenticateLocalUser(
        endToEndUser.email,
        selfChangedPassword
      );
      localPrincipal = verifyLocalSession(changedLogin.token);
      assert.deepEqual(changedLogin.user.permissions, ["relay:control"]);
      assert.equal(
        await authorizeLocalAction(localPrincipal, "transaction:resolve"),
        false
      );

      process.env.CLOUD_API_URL = "http://127.0.0.1:1";
      await errorCode(synchronizeAuthorization(), "CLOUD_UNAVAILABLE");
      assert.equal(
        (await authenticateLocalUser(endToEndUser.email, selfChangedPassword)).user
          .email,
        endToEndUser.email
      );
      process.env.CLOUD_API_URL = cloudOrigin;
      await synchronizeAuthorization();
      await synchronizeAuthorization();
      assert.equal(
        (await localPool.query(
          "SELECT count(*)::int AS count FROM app_users WHERE global_user_id = $1",
          [endToEndUser.id]
        )).rows[0].count,
        1
      );

      const reset = await resetUserPassword(
        principal,
        endToEndUser.id,
        otherBranchId
      );
      await synchronizeAuthorization();
      await errorCode(
        authenticateLocalUser(endToEndUser.email, selfChangedPassword),
        "INVALID_CREDENTIALS"
      );
      const newPassword = "test-cross-backend-reset-password";
      await activateLocalUser(reset.activationToken, newPassword, randomUUID());
      await synchronizeAuthorization();
      await errorCode(
        authenticateLocalUser(endToEndUser.email, initialPassword),
        "INVALID_CREDENTIALS"
      );
      await errorCode(
        authenticateLocalUser(endToEndUser.email, selfChangedPassword),
        "INVALID_CREDENTIALS"
      );
      assert.equal(
        (await authenticateLocalUser(endToEndUser.email, newPassword)).user.email,
        endToEndUser.email
      );

      await updateUser(principal, endToEndUser.id, {
        name: endToEndUser.name,
        email: endToEndUser.email,
        role: "employee",
        permissions: ["relay:control"],
        branchIds: [otherBranchId],
        isActive: false,
      });
      await synchronizeAuthorization();
      await errorCode(
        authenticateLocalUser(endToEndUser.email, newPassword),
        "INVALID_CREDENTIALS"
      );
      assert.equal(
        (
          await localPool.query(
            "SELECT is_active FROM app_users WHERE global_user_id = $1",
            [endToEndUser.id]
          )
        ).rows[0].is_active,
        false
      );
      for (const request of localCloudRequests) {
        assert.equal(request.body.includes(initialPassword), false);
        assert.equal(request.body.includes(newPassword), false);
        assert.equal(request.body.includes("$argon2id$"), false);
        assert.equal(request.body.includes("passwordVerifier"), false);
      }
    } finally {
      global.fetch = originalFetch;
      if (localPrisma) await localPrisma.$disconnect();
      if (localPool) await localPool.end();
      const localIdentity = await localAdminPool.query(
        "SELECT current_database() AS database, inet_server_addr()::text AS address"
      );
      if (
        localIdentity.rows[0].database !== localDatabase ||
        localIdentity.rows[0].address.split("/")[0] !== localHost
      ) {
        throw new Error("Refusing Local user-sync schema cleanup outside the test database.");
      }
      if (localSchemaCreated) {
        await localAdminPool.query(`DROP SCHEMA "${localSchema}" CASCADE`);
      }
      await localAdminPool.end();
      for (const [name, value] of Object.entries(originalLocalEnvironment)) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    }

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
      "DELETE FROM auth_audit_log WHERE organization_id = $1",
      [bootstrapOrganizationId]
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
      "DELETE FROM user_change_log WHERE organization_id = $1",
      [bootstrapOrganizationId]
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
      "DELETE FROM user_branch_grants WHERE organization_id = $1",
      [bootstrapOrganizationId]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM app_users WHERE organization_id = $1",
      [organizationId]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM app_users WHERE id = $1",
      [bootstrapAdminId]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM branches WHERE organization_id = $1",
      [organizationId]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM organizations WHERE id = $1",
      [organizationId]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM branches WHERE organization_id = $1",
      [bootstrapOrganizationId]
    ).catch(() => undefined);
    await pool.query(
      "DELETE FROM organizations WHERE id = $1",
      [bootstrapOrganizationId]
    ).catch(() => undefined);
    await pool.end();
  }
});
