const assert = require("node:assert/strict");
const { randomBytes, randomUUID, createPublicKey } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const jwt = require("jsonwebtoken");
const { test } = require("node:test");
const dotenv = require("dotenv");
const express = require("express");

const expectedDatabase = "api_relay_local_auth_test";
const runIntegration = process.env.RUN_LOCAL_AUTH_INTEGRATION_TESTS === "1";
if (runIntegration && process.env.PGDATABASE !== expectedDatabase) {
  throw new Error(
    `Refusing Local auth integration tests outside ${expectedDatabase}.`
  );
}
if (runIntegration && !/^[a-z][a-z0-9_]*$/.test(process.env.PGSCHEMA || "")) {
  throw new Error("Local auth integration tests require an isolated PGSCHEMA.");
}

const integrationOptions = runIntegration
  ? {}
  : {
      skip:
        "Set RUN_LOCAL_AUTH_INTEGRATION_TESTS=1 and PGDATABASE=api_relay_local_auth_test.",
    };

const { createDatabasePool } = require("./helpers/databasePool");
const pool = createDatabasePool();
const { prisma } = require("../dist/local/src/db/prisma");
const { initializeDatabase } = require("../dist/local/src/db/initializeDatabase");
const {
  activateUser,
  authenticateUser,
  authorizeLocalAction,
  changePassword,
  enrollDevice,
  isLocalPrincipalBoundToInstallation,
  synchronizeAuthorization,
  verifyLocalSession,
} = require("../dist/local/src/services/authService");
const {
  isAllowedSocketOrigin,
  setupSocketHandlers,
} = require("../dist/local/src/socket/socketHandler");
const relayHardware = require("../dist/local/src/services/relayHardware");
const relayStatePersistence = require("../dist/local/src/services/relayStatePersistence");
const { clearRelayTimer, getRelayState, resetRelay } = require("../dist/local/src/services/relayState");

const errorCode = async (promise, code) =>
  assert.rejects(promise, (error) => error?.code === code);

test("Socket.IO allows configured localhost origins only", () => {
  const allowedOrigins = [
    "http://127.0.0.1:4000",
    "http://localhost:4000",
  ];

  assert.equal(
    isAllowedSocketOrigin("http://localhost:4000", allowedOrigins),
    true
  );
  assert.equal(
    isAllowedSocketOrigin("http://attacker.localhost:4000", allowedOrigins),
    false
  );
  assert.equal(isAllowedSocketOrigin(undefined, allowedOrigins), false);
  assert.equal(isAllowedSocketOrigin(undefined, allowedOrigins, true), true);
});

test(
  "Local activation, password, offline lease, device revocation, and Socket.IO authorization",
  integrationOptions,
  async (t) => {
    t.mock.timers.enable({
      apis: ["Date"],
      now: new Date(),
    });

    await initializeDatabase();

    const cloudEnv = dotenv.parse(
      readFileSync(path.resolve(process.cwd(), "../cloud-be/.env"))
    );
    const cloudPrivateKey = Buffer.from(
      cloudEnv.CLOUD_AUTH_SIGNING_PRIVATE_KEY_BASE64 || "",
      "base64"
    ).toString("utf8");
    const cloudPublicKey = createPublicKey(cloudPrivateKey);
    const configuredPublicKey = createPublicKey(
      Buffer.from(
        process.env.CLOUD_AUTH_SIGNING_PUBLIC_KEY_BASE64 || "",
        "base64"
      ).toString("utf8")
    );
    assert.deepEqual(
      cloudPublicKey.export({ type: "spki", format: "der" }),
      configuredPublicKey.export({ type: "spki", format: "der" })
    );

    const organizationId = randomUUID();
    const branchId = randomUUID();
    const otherBranchId = randomUUID();
    const deviceId = randomUUID();
    const syncNodeId = randomUUID();
    const cashierId = randomUUID();
    const secondCashierId = randomUUID();
    const unauthorizedCashierId = randomUUID();
    const cashierEmail = `cashier-${randomUUID()}@example.invalid`;
    const secondCashierEmail = `cashier-${randomUUID()}@example.invalid`;
    const unauthorizedCashierEmail = `cashier-${randomUUID()}@example.invalid`;
    const cashierPassword = "local-cashier-password-123";
    const secondPassword = "second-cashier-password-123";
    const unauthorizedPassword = "unauthorized-cashier-password-123";
    const resetPassword = "reset-cashier-password-123";
    const enrollmentCode = randomBytes(32).toString("base64url");
    const enrollmentRequestId = randomUUID();
    const cloudRequests = [];
    const relayCalls = [];
    let cloudOnline = true;
    const originalFetch = global.fetch;
    const originalSendRelay = relayHardware.sendRelay;
    const originalSaveState = relayStatePersistence.saveStateToFile;
    let migrationsReady = false;
    let tableId;
    const paymentTestSessionIds = [];
    const paymentTestTransactionIds = [];

    const makeActivation = ({
      userId,
      email,
      name,
      activationId = randomUUID(),
      assignedBranchId = branchId,
      active = true,
      permissions = ["relay:control", "transaction:resolve"],
      offlineValidUntil = new Date(Date.now() + 24 * 60 * 60 * 1000),
    }) => {
      return {
        token: randomBytes(32).toString("base64url"),
        claims: {
          activationId,
          globalUserId: userId,
          organizationId,
          branchId: assignedBranchId,
          name,
          email,
          role: "employee",
          permissions,
          authEpoch: 1,
          revision: 1,
          active,
          cloudAuthorizedAt: new Date().toISOString(),
          offlineValidUntil: offlineValidUntil.toISOString(),
        },
      };
    };

    const activations = new Map();
    const makeSnapshot = ({
      deviceActive = true,
      users = [],
      policyVersion = 1,
    } = {}) => ({
      syncNodeId,
      organizationId,
      branchId,
      deviceActive,
      cloudAuthorizedAt: new Date().toISOString(),
      policyVersion,
      users: users.map((user) => ({
        ...user,
        validFrom: new Date().toISOString(),
        offlineValidUntil: new Date(
          Date.now() + 24 * 60 * 60 * 1000
        ).toISOString(),
      })),
    });
    let currentSnapshot = makeSnapshot();
    let devicePublicKey;
    let authServer;

    const signedSnapshot = (snapshot) =>
      jwt.sign(snapshot, cloudPrivateKey, {
        algorithm: "RS256",
        issuer: "api-relay-cloud-auth",
        audience: `local-auth:${syncNodeId}`,
        expiresIn: "5m",
      });

    global.fetch = async (input, init = {}) => {
      const url = String(input);
      if (!url.includes("/api/auth/")) return originalFetch(input, init);
      assert.equal(init.headers?.["x-local-cloud-secret"], undefined);
      if (!cloudOnline && url.endsWith("/auth/authorization-sync")) {
        throw new Error("Simulated Cloud outage.");
      }
      const body = init.body ? JSON.parse(init.body) : {};
      cloudRequests.push({ url, body });

      if (url.endsWith("/auth/devices/claim")) {
        if (body.enrollmentCode !== enrollmentCode) {
          return Response.json(
            { status: "error", message: "Invalid enrollment code." },
            { status: 401 }
          );
        }
        devicePublicKey = body.publicKey;
        return Response.json({
          status: "success",
          data: {
            organizationId,
            organizationName: "Local Auth Test",
            branchId,
            branchCode: "local-auth",
            branchName: "Local Auth Test Branch",
            businessTimezone: "Asia/Makassar",
            deviceId,
            syncNodeId,
          },
        });
      }

      if (url.endsWith("/auth/activations/claim")) {
        const activation = activations.get(body.activationToken);
        if (!activation) {
          return Response.json(
            { status: "error", message: "Invalid activation credential." },
            { status: 401 }
          );
        }
        const grantToken = jwt.sign(
          { ...activation.claims, requestId: body.requestId },
          cloudPrivateKey,
          {
            algorithm: "RS256",
            issuer: "api-relay-cloud-auth",
            audience: "local-auth-activation",
            expiresIn: "5m",
          }
        );
        return Response.json({
          status: "success",
          data: { grantToken },
        });
      }

      if (url.endsWith("/auth/authorization-sync")) {
        const assertion = init.headers?.authorization?.replace(/^Bearer /, "");
        assert.ok(devicePublicKey);
        const claims = jwt.verify(assertion, devicePublicKey, {
          algorithms: ["RS256"],
          issuer: `sync-node:${syncNodeId}`,
          audience: "cloud-auth-sync",
        });
        assert.equal(claims.deviceId, deviceId);
        assert.equal(claims.branchId, branchId);
        assert.deepEqual(body, {});
        return Response.json({
          status: "success",
          data: { signedSnapshot: signedSnapshot(currentSnapshot) },
        });
      }

      throw new Error(`Unexpected Cloud auth request: ${url}`);
    };

    relayHardware.sendRelay = async (relay, on) => {
      if (relay === 9 && on) {
        throw new Error("Arduino is unavailable; serial connection is not ready.");
      }
      relayCalls.push({ relay, on });
    };
    relayStatePersistence.saveStateToFile = () => {};

    const connectMockSocket = async (cookie) => {
      const io = {
        middleware: null,
        connectionHandler: null,
        use(handler) {
          this.middleware = handler;
        },
        on(event, handler) {
          if (event === "connection") this.connectionHandler = handler;
        },
        emit() {},
      };
      setupSocketHandlers(io, () => {});

      const handlers = new Map();
      const emitted = [];
      const socket = {
        handshake: { headers: { cookie: cookie || "" } },
        data: {},
        on(event, handler) {
          handlers.set(event, handler);
        },
        emit(event, data) {
          emitted.push({ event, data });
        },
      };
      const middlewareError = await new Promise((resolve) => {
        io.middleware(socket, (error) => resolve(error || null));
      });
      if (!middlewareError) io.connectionHandler(socket);
      return {
        socket,
        handlers,
        emitted,
        middlewareError,
      };
    };

    const expectSocketReject = async (cookie) => {
      const rejected = await connectMockSocket(cookie);
      assert.ok(rejected.middlewareError);
      return rejected;
    };

    try {
      migrationsReady = true;
      await pool.query(
        `INSERT INTO organizations (id, name)
         VALUES ($1, 'Local Auth Test')`,
        [organizationId]
      );
      await pool.query(
        `INSERT INTO branches (id, organization_id, code, name, business_timezone)
         VALUES ($1, $2, 'local-auth', 'Local Auth Test Branch', 'Asia/Makassar'),
                ($3, $2, 'other', 'Other Branch', 'Asia/Makassar')`,
        [branchId, organizationId, otherBranchId]
      );

      const invalidEnrollmentRequestId = randomUUID();
      await errorCode(
        enrollDevice(
          randomBytes(32).toString("base64url"),
          "Local auth test device",
          invalidEnrollmentRequestId
        ),
        "CLOUD_REJECTED"
      );
      const device = await enrollDevice(
        enrollmentCode,
        "Local auth test device",
        invalidEnrollmentRequestId
      );
      assert.deepEqual(
        await enrollDevice(
          enrollmentCode,
          "Local auth test device",
          invalidEnrollmentRequestId
        ),
        device
      );
      await errorCode(
        enrollDevice(enrollmentCode, "Another device", randomUUID()),
        "DEVICE_ALREADY_ENROLLED"
      );
      const deviceCredential = await pool.query(
        `SELECT device_private_key_ciphertext
         FROM local_installation WHERE id = 1`
      );
      assert.ok(Buffer.isBuffer(deviceCredential.rows[0].device_private_key_ciphertext));
      assert.equal(
        deviceCredential.rows[0].device_private_key_ciphertext
          .toString("utf8")
          .includes("PRIVATE KEY"),
        false
      );

      const invalidToken = randomBytes(32).toString("base64url");
      await errorCode(
        activateUser(invalidToken, cashierPassword, randomUUID()),
        "CLOUD_REJECTED"
      );

      const wrongBranchActivation = makeActivation({
        userId: cashierId,
        email: cashierEmail,
        name: "Local Cashier",
        assignedBranchId: otherBranchId,
      });
      activations.set(wrongBranchActivation.token, wrongBranchActivation);
      await errorCode(
        activateUser(
          wrongBranchActivation.token,
          cashierPassword,
          randomUUID()
        ),
        "BRANCH_MISMATCH"
      );

      const expiredActivation = makeActivation({
        userId: cashierId,
        email: cashierEmail,
        name: "Local Cashier",
        offlineValidUntil: new Date(Date.now() - 60 * 1000),
      });
      activations.set(expiredActivation.token, expiredActivation);
      await errorCode(
        activateUser(expiredActivation.token, cashierPassword, randomUUID()),
        "CLOUD_ASSERTION_INVALID"
      );

      const cashierActivation = makeActivation({
        userId: cashierId,
        email: cashierEmail,
        name: "Local Cashier",
      });
      activations.set(cashierActivation.token, cashierActivation);
      const activationRequestId = randomUUID();
      const [activationResult, activationRetry] = await Promise.all([
        activateUser(
          cashierActivation.token,
          cashierPassword,
          activationRequestId
        ),
        activateUser(
          cashierActivation.token,
          cashierPassword,
          activationRequestId
        ),
      ]);
      assert.deepEqual(Object.keys(activationResult).sort(), [
        "activated",
        "globalUserId",
      ]);
      assert.equal(activationResult.activated, true);
      assert.equal(activationResult.globalUserId, cashierId);
      assert.deepEqual(activationRetry, activationResult);
      await errorCode(
        activateUser(
          cashierActivation.token,
          cashierPassword,
          randomUUID()
        ),
        "ACTIVATION_ALREADY_USED"
      );

      const passwordReset = makeActivation({
        userId: cashierId,
        email: cashierEmail,
        name: "Local Cashier",
      });
      activations.set(passwordReset.token, passwordReset);
      const resetResult = await activateUser(
        passwordReset.token,
        resetPassword,
        randomUUID()
      );
      assert.equal(resetResult.activated, true);

      const localCredential = await pool.query(
        `SELECT c.password_verifier, c.credential_version,
                u.password_hash
         FROM local_user_credentials c
         JOIN app_users u ON u.id = c.app_user_id
         WHERE u.global_user_id = $1`,
        [cashierId]
      );
      assert.match(localCredential.rows[0].password_verifier, /^\$argon2id\$/);
      assert.equal(localCredential.rows[0].credential_version, "2");
      assert.equal(
        localCredential.rows[0].password_hash,
        "!local-argon2-verifier-only!"
      );
      const localResetAudit = await pool.query(
        `SELECT event_type FROM local_auth_audit_log
         WHERE app_user_id = (
           SELECT id FROM app_users WHERE global_user_id = $1
         )
         ORDER BY occurred_at`,
        [cashierId]
      );
      assert.deepEqual(
        localResetAudit.rows.map((row) => row.event_type),
        ["activation_completed", "password_reset_applied"]
      );
      for (const request of cloudRequests) {
        const body = JSON.stringify(request.body);
        assert.equal(body.includes(cashierPassword), false);
        assert.equal(body.includes(resetPassword), false);
        assert.equal(body.includes("$argon2id$"), false);
        assert.equal("password" in request.body, false);
      }

      await errorCode(
        authenticateUser(cashierEmail, cashierPassword),
        "INVALID_CREDENTIALS"
      );
      const cashierSession = await authenticateUser(cashierEmail, resetPassword);
      const cashierPrincipal = verifyLocalSession(cashierSession.token);
      assert.equal(cashierPrincipal.globalUserId, cashierId);
      const changedPassword = "changed-local-password-123";
      const cloudRequestCountBeforePasswordChange = cloudRequests.length;
      assert.deepEqual(
        await changePassword(
          cashierPrincipal,
          resetPassword,
          changedPassword
        ),
        { changed: true }
      );
      assert.equal(cloudRequests.length, cloudRequestCountBeforePasswordChange);
      await errorCode(
        authenticateUser(cashierEmail, resetPassword),
        "INVALID_CREDENTIALS"
      );
      const changedSession = await authenticateUser(
        cashierEmail,
        changedPassword
      );
      const passwordAudit = await pool.query(
        `SELECT event_type FROM local_auth_audit_log
         WHERE app_user_id = (
           SELECT id FROM app_users WHERE global_user_id = $1
         ) AND event_type = 'password_changed'`,
        [cashierId]
      );
      assert.equal(passwordAudit.rowCount, 1);

      const secondActivation = makeActivation({
        userId: secondCashierId,
        email: secondCashierEmail,
        name: "Second Cashier",
      });
      activations.set(secondActivation.token, secondActivation);
      await activateUser(
        secondActivation.token,
        secondPassword,
        randomUUID()
      );
      const secondSession = await authenticateUser(
        secondCashierEmail,
        secondPassword
      );
      const secondPrincipal = verifyLocalSession(secondSession.token);

      const unauthorizedActivation = makeActivation({
        userId: unauthorizedCashierId,
        email: unauthorizedCashierEmail,
        name: "Unauthorized Cashier",
        permissions: [],
      });
      activations.set(unauthorizedActivation.token, unauthorizedActivation);
      await activateUser(
        unauthorizedActivation.token,
        unauthorizedPassword,
        randomUUID()
      );
      const unauthorizedSession = await authenticateUser(
        unauthorizedCashierEmail,
        unauthorizedPassword
      );

      currentSnapshot = makeSnapshot({
        users: [
          {
            globalUserId: cashierId,
            name: "Local Cashier",
            email: cashierEmail,
            role: "employee",
            active: true,
            activated: true,
            authEpoch: 1,
            revision: 1,
            permissions: ["relay:control", "transaction:resolve"],
          },
          {
            globalUserId: secondCashierId,
            name: "Second Cashier",
            email: secondCashierEmail,
            role: "employee",
            active: true,
            activated: true,
            authEpoch: 1,
            revision: 1,
            permissions: ["relay:control", "transaction:resolve"],
          },
          {
            globalUserId: unauthorizedCashierId,
            name: "Unauthorized Cashier",
            email: unauthorizedCashierEmail,
            role: "employee",
            active: true,
            activated: true,
            authEpoch: 1,
            revision: 1,
            permissions: [],
          },
        ],
      });
      await synchronizeAuthorization();
      assert.equal(
        await isLocalPrincipalBoundToInstallation(cashierPrincipal),
        true
      );
      assert.equal(
        await authorizeLocalAction(cashierPrincipal, "relay:control"),
        true,
        JSON.stringify(
          (
            await pool.query(
              `SELECT u.is_active, u.auth_epoch AS user_auth_epoch,
                      g.auth_epoch, g.permissions, g.is_active AS grant_active,
                      a.offline_lease_expires_at, a.clock_rollback_detected,
                      a.last_server_time_at
               FROM app_users u
               LEFT JOIN user_branch_grants g
                 ON g.global_user_id = u.global_user_id
                AND g.branch_id = $2
               CROSS JOIN local_authorization_state a
               WHERE u.global_user_id = $1 AND a.id = 1`,
              [cashierId, branchId]
            )
          ).rows[0],
          (_key, value) => (value instanceof Date ? value.toISOString() : value)
        )
      );
      cloudOnline = false;
      await errorCode(synchronizeAuthorization(), "CLOUD_UNAVAILABLE");
      assert.equal(
        await authenticateUser(cashierEmail, changedPassword).then(() => true),
        true
      );
      cloudOnline = true;

      const missingSocket = await expectSocketReject("");
      assert.match(missingSocket.middlewareError.message, /unauthorized/i);
      await expectSocketReject("local_session=not-a-valid-jwt");
      const expiredToken = jwt.sign(
        {
          globalUserId: cashierId,
          organizationId,
          branchId,
          deviceId,
          role: "employee",
          permissions: ["relay:control"],
          authEpoch: 1,
        },
        process.env.LOCAL_JWT_SECRET,
        {
          algorithm: "HS256",
          subject: cashierPrincipal.userId,
          issuer: "api-relay-local",
          audience: "local-fe",
          expiresIn: "-1h",
        }
      );
      await expectSocketReject(`local_session=${expiredToken}`);
      const crossBranchToken = jwt.sign(
        {
          globalUserId: cashierId,
          organizationId,
          branchId: otherBranchId,
          deviceId,
          role: "employee",
          permissions: ["relay:control"],
          authEpoch: 1,
        },
        process.env.LOCAL_JWT_SECRET,
        {
          algorithm: "HS256",
          subject: cashierPrincipal.userId,
          issuer: "api-relay-local",
          audience: "local-fe",
          expiresIn: "1h",
        }
      );
      await expectSocketReject(`local_session=${crossBranchToken}`);

      const cashierSocket = await connectMockSocket(
        `local_session=${changedSession.token}`
      );
      assert.equal(cashierSocket.middlewareError, null);
      const secondCashierSocket = await connectMockSocket(
        `local_session=${secondSession.token}`
      );
      assert.equal(secondCashierSocket.middlewareError, null);

      const unauthorizedSocket = await connectMockSocket(
        `local_session=${unauthorizedSession.token}`
      );
      assert.equal(unauthorizedSocket.middlewareError, null);
      tableId = `auth-integration-${randomUUID()}`;
      await unauthorizedSocket.handlers.get("control_relay")({
        tableId,
        relay: 8,
        on: true,
        duration: 60 * 60 * 1000,
        customerName: "Auth Test",
        paymentType: "tunai",
        paymentOption: "now",
        pricingTiers: [{ from: "00:00", to: "23:59", price: 60000 }],
        promos: [],
        cashierName: "forged cashier",
      });
      assert.equal(
        unauthorizedSocket.emitted.some(
          (event) => event.event === "relay_error"
        ),
        true
      );
      await unauthorizedSocket.handlers.get("request_initial_state")();
      const restrictedState = unauthorizedSocket.emitted.find(
        (event) => event.event === "initial_state"
      );
      assert.deepEqual(restrictedState.data, {});

      const cashierStart = {
        tableId,
        relay: 8,
        on: true,
        duration: 60 * 60 * 1000,
        customerName: "Auth Test",
        paymentType: "tunai",
        paymentOption: "now",
        pricingTiers: [{ from: "00:00", to: "23:59", price: 60000 }],
        promos: [],
        cashierName: "forged cashier",
      };
      const emittedBeforeFailedStart = cashierSocket.emitted.length;
      await cashierSocket.handlers.get("control_relay")({
        ...cashierStart,
        relay: 9,
      });
      assert.ok(
        cashierSocket.emitted
          .slice(emittedBeforeFailedStart)
          .some(
            (event) =>
              event.event === "relay_error" &&
              event.data.tableId === tableId &&
              event.data.error.includes("Arduino")
          )
      );

      await cashierSocket.handlers.get("control_relay")(cashierStart);
      assert.equal(getRelayState()[tableId].cashierName, "Local Cashier");
      assert.deepEqual(relayCalls.at(-1), { relay: 8, on: true });

      const activeSession = await pool.query(
        `SELECT cashier_name, status FROM billing_sessions
         WHERE table_id = $1`,
        [tableId]
      );
      assert.equal(activeSession.rows[0].cashier_name, "Local Cashier");
      assert.equal(activeSession.rows[0].status, "active");

      await unauthorizedSocket.handlers.get("request_initial_state")();
      const stateForUnauthorizedCashier = unauthorizedSocket.emitted
        .filter((event) => event.event === "initial_state")
        .at(-1);
      assert.equal(stateForUnauthorizedCashier.data[tableId], undefined);

      await secondCashierSocket.handlers.get("control_relay")({
        tableId,
        relay: 8,
        on: false,
      });
      assert.ok(
        secondCashierSocket.emitted.filter(
          (event) => event.event === "relay_error"
        ).length >= 1
      );

      cloudOnline = false;
      t.mock.timers.tick(24 * 60 * 60 * 1000 + 1);
      await errorCode(
        authenticateUser(cashierEmail, changedPassword),
        "CLOUD_UNAVAILABLE"
      );
      cloudOnline = true;
      assert.equal(
        await authorizeLocalAction(cashierPrincipal, "relay:control"),
        false
      );
      assert.equal(
        await authorizeLocalAction(
          cashierPrincipal,
          "relay:control",
          true
        ),
        true
      );
      await cashierSocket.handlers.get("control_relay")({
        tableId,
        relay: 8,
        on: false,
      });
      assert.deepEqual(relayCalls.at(-1), { relay: 8, on: false });
      const completed = await pool.query(
        `SELECT t.payment_status, t.cashier_name, b.status
         FROM transactions t
         JOIN billing_sessions b ON b.id = t.billing_session_id
         WHERE b.table_id = $1`,
        [tableId]
      );
      assert.equal(completed.rowCount, 1);
      assert.equal(completed.rows[0].payment_status, "paid");
      assert.equal(completed.rows[0].cashier_name, "Local Cashier");
      assert.equal(completed.rows[0].status, "completed");

      currentSnapshot = makeSnapshot({ users: currentSnapshot.users });
      await synchronizeAuthorization();

      const createUnpaidTransaction = async (relayNumber) => {
        const sessionId = randomUUID();
        const transactionId = randomUUID();
        const paymentTableId = `payment-route-${randomUUID()}`;
        paymentTestSessionIds.push(sessionId);
        paymentTestTransactionIds.push(transactionId);
        const { rows: paymentStartRows } = await pool.query(
          "SELECT NOW() - INTERVAL '1 hour' AS started_at"
        );
        const paymentStartedAt = paymentStartRows[0].started_at;
        await pool.query(
          `INSERT INTO billing_sessions (
             id, table_id, relay_number, status, cashier_name,
             customer_name, payment_type, payment_option, pricing_snapshot,
             billing_rule_snapshot, started_at, ended_at, organization_id,
             branch_id, device_id, global_user_id
           ) VALUES (
             $1, $2, $3, 'completed', 'Local Cashier',
             'Unpaid customer', 'bb', 'later', $4, $5, $6, NOW(),
             $7, $8, $9, $10
           )`,
          [
            sessionId,
            paymentTableId,
            relayNumber,
            JSON.stringify({ pricingTiers: [], promos: [] }),
            JSON.stringify({ businessTimezone: "Asia/Makassar" }),
            paymentStartedAt,
            organizationId,
            branchId,
            deviceId,
            cashierId,
          ]
        );
        await pool.query(
          `INSERT INTO transactions (
             id, billing_session_id, table_id, relay_number,
             cashier_name, customer_name, start_time, end_time,
             duration_seconds, payment_type, payment_option, payment_status,
             pricing_type, total_amount, pricing_snapshot,
             billing_rule_snapshot, organization_id, branch_id, device_id,
             global_user_id
           ) VALUES (
             $1, $2, $3, $4, 'Local Cashier', 'Unpaid customer',
             $5, NOW(), 3600, 'bb', 'later', 'unpaid', 'hourly', 5000,
             $6, $7, $8, $9, $10, $11
           )`,
          [
            transactionId,
            sessionId,
            paymentTableId,
            relayNumber,
            paymentStartedAt,
            JSON.stringify({ pricingTiers: [], promos: [] }),
            JSON.stringify({ businessTimezone: "Asia/Makassar" }),
            organizationId,
            branchId,
            deviceId,
            cashierId,
          ]
        );
        const {
          enqueueTransactionSnapshot,
        } = require("../dist/local/src/services/transactionOutbox");
        await prisma.$transaction((client) =>
          enqueueTransactionSnapshot(client, transactionId, new Date())
        );
        return transactionId;
      };
      const paymentTestTransactionId = await createUnpaidTransaction(6);
      const splitTestTransactionId = await createUnpaidTransaction(7);

      const localApp = express();
      localApp.use(express.json());
      localApp.use(
        "/api",
        require("../dist/local/src/routes/authRoutes").default
      );
      localApp.use(
        "/api",
        require("../dist/local/src/routes/transactionRoutes").default
      );
      authServer = localApp.listen(0, "127.0.0.1");
      await new Promise((resolve, reject) => {
        authServer.once("listening", resolve);
        authServer.once("error", reject);
      });
      const authAddress = authServer.address();
      const localAuthUrl = `http://127.0.0.1:${authAddress.port}/api`;
      const cashierCookie = `local_session=${encodeURIComponent(changedSession.token)}`;
      const transactionList = await originalFetch(
        `${localAuthUrl}/transactions`,
        { headers: { cookie: cashierCookie } }
      );
      assert.equal(transactionList.status, 200);
      const transactionListBody = await transactionList.json();
      assert.ok(
        transactionListBody.data.some(
          (transaction) => transaction.id === paymentTestTransactionId
        )
      );
      const missingSession = await originalFetch(
        `${localAuthUrl}/transactions`
      );
      assert.equal(missingSession.status, 401);
      const forbiddenUnpaid = await originalFetch(
        `${localAuthUrl}/transactions/unpaid`,
        {
          headers: {
            cookie: `local_session=${encodeURIComponent(unauthorizedSession.token)}`,
          },
        }
      );
      assert.equal(forbiddenUnpaid.status, 403);
      const forbiddenOpenBills = await originalFetch(
        `${localAuthUrl}/transactions/open-bills`,
        {
          headers: {
            cookie: `local_session=${encodeURIComponent(unauthorizedSession.token)}`,
          },
        }
      );
      assert.equal(forbiddenOpenBills.status, 403);
      const paymentResponse = await originalFetch(
        `${localAuthUrl}/transactions/${paymentTestTransactionId}/payment`,
        {
          method: "PATCH",
          headers: {
            cookie: cashierCookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            paymentType: "transfer",
            customerName: "Paid customer",
          }),
        }
      );
      assert.equal(paymentResponse.status, 200);
      const paymentBody = await paymentResponse.json();
      assert.equal(paymentBody.data.paymentStatus, "paid");
      assert.equal(paymentBody.data.payments.length, 1);
      assert.equal(paymentBody.data.payments[0].paymentType, "transfer");
      assert.equal(paymentBody.data.payments[0].amount, 5000);
      const retriedPayment = await originalFetch(
        `${localAuthUrl}/transactions/${paymentTestTransactionId}/payment`,
        {
          method: "PATCH",
          headers: {
            cookie: cashierCookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            paymentType: "transfer",
            customerName: "Paid customer",
          }),
        }
      );
      assert.equal(retriedPayment.status, 200);
      assert.equal((await retriedPayment.json()).data.payments.length, 1);
      const splitPayment = await originalFetch(
        `${localAuthUrl}/transactions/${splitTestTransactionId}/split-payment`,
        {
          method: "POST",
          headers: {
            cookie: cashierCookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            payments: [
              { paymentType: "tunai", amount: 2000 },
              { paymentType: "transfer", amount: 3000 },
            ],
          }),
        }
      );
      assert.equal(splitPayment.status, 410);
      assert.equal(
        (await splitPayment.json()).code,
        "SPLIT_PAYMENT_DISABLED"
      );
      const paymentEvents = await pool.query(
        `SELECT aggregate_version, payload
         FROM transaction_outbox
         WHERE aggregate_id = $1
         ORDER BY aggregate_version`,
        [paymentTestTransactionId]
      );
      assert.deepEqual(
        paymentEvents.rows.map((row) => Number(row.aggregate_version)),
        [1, 2]
      );
      assert.equal(
        paymentEvents.rows[1].payload.payload.transaction.paymentStatus,
        "paid"
      );
      assert.equal(
        paymentEvents.rows[1].payload.payload.transaction.payments[0].paymentType,
        "transfer"
      );
      const paymentMethodCorrection = await originalFetch(
        `${localAuthUrl}/transactions/${paymentTestTransactionId}/payment-method`,
        {
          method: "PATCH",
          headers: {
            cookie: cashierCookie,
            "content-type": "application/json",
          },
          body: JSON.stringify({ paymentType: "tunai" }),
        }
      );
      assert.equal(paymentMethodCorrection.status, 200);
      const correctedPaymentBody = await paymentMethodCorrection.json();
      assert.equal(correctedPaymentBody.data.paymentStatus, "paid");
      assert.equal(correctedPaymentBody.data.paymentType, "tunai");
      assert.equal(correctedPaymentBody.data.payments[0].paymentType, "tunai");
      assert.equal(correctedPaymentBody.data.payments[0].amount, 5000);
      const paymentCorrectionEvents = await pool.query(
        `SELECT aggregate_version, payload
         FROM transaction_outbox
         WHERE aggregate_id = $1
         ORDER BY aggregate_version`,
        [paymentTestTransactionId]
      );
      assert.deepEqual(
        paymentCorrectionEvents.rows.map((row) =>
          Number(row.aggregate_version)
        ),
        [1, 2, 3]
      );
      assert.equal(
        paymentCorrectionEvents.rows[2].payload.payload.transaction.payments[0]
          .paymentType,
        "tunai"
      );
      const splitEvents = await pool.query(
        `SELECT aggregate_version, payload
         FROM transaction_outbox
         WHERE aggregate_id = $1
         ORDER BY aggregate_version`,
        [splitTestTransactionId]
      );
      assert.deepEqual(
        splitEvents.rows.map((row) => Number(row.aggregate_version)),
        [1]
      );

      await pool.query(
        `UPDATE local_authorization_state
         SET last_server_time_at = $1, clock_rollback_detected = FALSE
         WHERE id = 1`,
        [new Date(Date.now() + 60 * 60 * 1000)]
      );
      await errorCode(
        authenticateUser(cashierEmail, changedPassword),
        "CLOCK_ROLLBACK_DETECTED"
      );
      currentSnapshot = makeSnapshot({
        policyVersion: 2,
        users: [
          {
            globalUserId: cashierId,
            name: "Local Cashier",
            email: cashierEmail,
            role: "employee",
            active: true,
            activated: true,
            authEpoch: 1,
            revision: 2,
            permissions: ["relay:control"],
          },
          {
            globalUserId: secondCashierId,
            name: "Second Cashier",
            email: secondCashierEmail,
            role: "employee",
            active: true,
            activated: true,
            authEpoch: 1,
            revision: 1,
            permissions: ["relay:control", "transaction:resolve"],
          },
          {
            globalUserId: unauthorizedCashierId,
            name: "Unauthorized Cashier",
            email: unauthorizedCashierEmail,
            role: "employee",
            active: true,
            activated: true,
            authEpoch: 1,
            revision: 1,
            permissions: [],
          },
        ],
      });
      await synchronizeAuthorization();
      assert.equal(
        await authenticateUser(cashierEmail, changedPassword).then(() => true),
        true
      );
      assert.equal(
        await authorizeLocalAction(cashierPrincipal, "transaction:resolve"),
        false
      );

      currentSnapshot = makeSnapshot({
        policyVersion: 3,
        users: [
          {
            globalUserId: cashierId,
            name: "Local Cashier",
            email: cashierEmail,
            role: "employee",
            active: false,
            activated: true,
            authEpoch: 2,
            revision: 3,
            permissions: [],
          },
          {
            globalUserId: secondCashierId,
            name: "Second Cashier",
            email: secondCashierEmail,
            role: "employee",
            active: true,
            activated: true,
            authEpoch: 1,
            revision: 1,
            permissions: ["relay:control", "transaction:resolve"],
          },
          {
            globalUserId: unauthorizedCashierId,
            name: "Unauthorized Cashier",
            email: unauthorizedCashierEmail,
            role: "employee",
            active: true,
            activated: true,
            authEpoch: 1,
            revision: 1,
            permissions: [],
          },
        ],
      });
      await synchronizeAuthorization();
      await errorCode(
        authenticateUser(cashierEmail, changedPassword),
        "INVALID_CREDENTIALS"
      );
      assert.equal(
        await authorizeLocalAction(cashierPrincipal, "relay:control"),
        false
      );
      const revokedCashierTableId = `revoked-cashier-${randomUUID()}`;
      await cashierSocket.handlers.get("control_relay")({
        tableId: revokedCashierTableId,
        relay: 7,
        on: true,
      });
      assert.ok(
        cashierSocket.emitted.some(
          (event) => event.event === "relay_error" &&
            event.data.tableId === revokedCashierTableId
        )
      );
      const revokedCashierSession = await pool.query(
        "SELECT id FROM billing_sessions WHERE table_id = $1",
        [revokedCashierTableId]
      );
      assert.equal(revokedCashierSession.rowCount, 0);

      const secondCookie = `local_session=${encodeURIComponent(secondSession.token)}`;
      const currentSession = await originalFetch(`${localAuthUrl}/auth/me`, {
        headers: { cookie: secondCookie },
      });
      assert.equal(currentSession.status, 200);
      const currentSessionBody = await currentSession.json();
      assert.deepEqual(
        currentSessionBody.data.user.permissions,
        secondPrincipal.permissions
      );
      const logout = await originalFetch(`${localAuthUrl}/auth/logout`, {
        method: "POST",
        headers: { cookie: secondCookie },
      });
      assert.equal(logout.status, 200);
      assert.match(logout.headers.get("set-cookie") || "", /Max-Age=0/);
      const replayedLocalSession = await originalFetch(`${localAuthUrl}/auth/me`, {
        headers: { cookie: secondCookie },
      });
      assert.equal(replayedLocalSession.status, 401);
      assert.equal(
        await authorizeLocalAction(secondPrincipal, "relay:control"),
        false
      );

      currentSnapshot = makeSnapshot({
        deviceActive: false,
        policyVersion: 4,
      });
      await synchronizeAuthorization();
      assert.equal(
        await isLocalPrincipalBoundToInstallation(cashierPrincipal),
        true
      );
      await errorCode(
        authenticateUser(secondCashierEmail, secondPassword),
        "DEVICE_NOT_ENROLLED"
      );
      assert.equal(
        await authorizeLocalAction(
          cashierPrincipal,
          "relay:control",
          true
        ),
        true
      );

      await cashierSocket.handlers.get("request_initial_state")();
      assert.ok(
        cashierSocket.emitted.some(
          (event) => event.event === "initial_state"
        )
      );
    } finally {
      global.fetch = originalFetch;
      relayHardware.sendRelay = originalSendRelay;
      relayStatePersistence.saveStateToFile = originalSaveState;
      if (authServer) {
        await new Promise((resolve) => authServer.close(resolve));
      }
      if (tableId) {
        clearRelayTimer(tableId);
        resetRelay(tableId);
      }
      if (migrationsReady) {
        const cleanup = await pool.connect();
        try {
          await cleanup.query("BEGIN");
          if (tableId) {
            await cleanup.query(
              `DELETE FROM transaction_outbox
               WHERE aggregate_id IN (
                 SELECT id FROM transactions
                 WHERE billing_session_id IN (
                   SELECT id FROM billing_sessions WHERE table_id = $1
                 )
               )`,
              [tableId]
            );
            await cleanup.query(
              `DELETE FROM payments
               WHERE transaction_id IN (
                 SELECT id FROM transactions
                 WHERE billing_session_id IN (
                   SELECT id FROM billing_sessions WHERE table_id = $1
                 )
               )`,
              [tableId]
            );
            await cleanup.query(
              `DELETE FROM transactions WHERE billing_session_id IN (
                 SELECT id FROM billing_sessions WHERE table_id = $1
               )`,
              [tableId]
            );
            await cleanup.query(
              "DELETE FROM relay_states WHERE table_id = $1",
              [tableId]
            );
            await cleanup.query(
              "DELETE FROM billing_sessions WHERE table_id = $1",
              [tableId]
            );
          }
          for (const paymentTestTransactionId of paymentTestTransactionIds) {
            await cleanup.query(
              "DELETE FROM transaction_outbox WHERE aggregate_id = $1",
              [paymentTestTransactionId]
            );
            await cleanup.query(
              "DELETE FROM payments WHERE transaction_id = $1",
              [paymentTestTransactionId]
            );
            await cleanup.query(
              "DELETE FROM transactions WHERE id = $1",
              [paymentTestTransactionId]
            );
          }
          for (const paymentTestSessionId of paymentTestSessionIds) {
            await cleanup.query(
              "DELETE FROM billing_sessions WHERE id = $1",
              [paymentTestSessionId]
            );
          }
          await cleanup.query(
            "UPDATE local_installation SET organization_id = NULL, branch_id = NULL, sync_node_id = NULL, device_id = NULL, enrollment_status = 'unregistered', enrolled_at = NULL, device_private_key_ciphertext = NULL, enrollment_request_id = NULL, pending_enrollment_request_id = NULL, pending_device_private_key_ciphertext = NULL, pending_device_public_key = NULL WHERE id = 1"
          );
          await cleanup.query(
            `DELETE FROM local_activation_records
             WHERE global_user_id = ANY($1::uuid[])`,
            [[cashierId, secondCashierId, unauthorizedCashierId]]
          );
          await cleanup.query(
            `DELETE FROM local_auth_audit_log
             WHERE app_user_id IN (
               SELECT id FROM app_users
               WHERE global_user_id = ANY($1::uuid[])
             )`,
            [[cashierId, secondCashierId, unauthorizedCashierId]]
          );
          await cleanup.query(
            "DELETE FROM user_branch_grants WHERE global_user_id = ANY($1::uuid[])",
            [[cashierId, secondCashierId, unauthorizedCashierId]]
          );
          await cleanup.query(
            "DELETE FROM local_user_credentials WHERE app_user_id IN (SELECT id FROM app_users WHERE global_user_id = ANY($1::uuid[]))",
            [[cashierId, secondCashierId, unauthorizedCashierId]]
          );
          await cleanup.query(
            "DELETE FROM app_users WHERE global_user_id = ANY($1::uuid[])",
            [[cashierId, secondCashierId, unauthorizedCashierId]]
          );
          await cleanup.query(
            "DELETE FROM sync_nodes WHERE id = $1",
            [syncNodeId]
          );
          await cleanup.query(
            "DELETE FROM cashier_devices WHERE id = $1",
            [deviceId]
          );
          await cleanup.query(
            "DELETE FROM branches WHERE id = ANY($1::uuid[])",
            [[branchId, otherBranchId]]
          );
          await cleanup.query(
            "DELETE FROM organizations WHERE id = $1",
            [organizationId]
          );
          await cleanup.query(
            `UPDATE local_authorization_state
             SET last_cloud_authorized_at = NULL,
                 offline_lease_expires_at = NULL,
                 policy_version = 0, last_server_time_at = NULL,
                 clock_rollback_detected = FALSE, updated_at = NOW()
             WHERE id = 1`
          );
          await cleanup.query("COMMIT");
        } catch (error) {
          await cleanup.query("ROLLBACK");
          throw error;
        } finally {
          cleanup.release();
        }
      }
      await pool.end();
      await prisma.$disconnect();
    }
  }
);
