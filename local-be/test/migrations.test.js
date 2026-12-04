const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { test } = require("node:test");
const { Pool } = require("pg");

const { runMigrations } = require("../dist/local-be/src/db/migrate");
const databaseName = process.env.MIGRATION_TEST_DB_NAME;
const skip = databaseName ? false : "Set MIGRATION_TEST_DB_NAME to an isolated test database.";

if (databaseName && !/^api_relay_.*_test(?:_.*)?$/.test(databaseName)) {
  throw new Error("MIGRATION_TEST_DB_NAME must identify an api_relay_*_test database.");
}

const makePool = (options = {}) =>
  new Pool({
    host: process.env.PGHOST || "/tmp",
    port: Number(process.env.PGPORT) || 5432,
    database: databaseName,
    user: process.env.PGUSER || process.env.USER || "postgres",
    password: process.env.PGPASSWORD || undefined,
    ...options,
  });

test("Local migration failure rolls back and releases its advisory lock", async () => {
  const statements = [];
  let released = false;
  const client = {
    query: async (sql) => {
      const statement = String(sql);
      statements.push(statement);
      if (statement.includes("SELECT checksum FROM local_schema_migrations")) {
        return { rowCount: 0, rows: [] };
      }
      if (statement.includes("CREATE TABLE billing_sessions")) {
        throw new Error("synthetic migration failure");
      }
      return { rowCount: 0, rows: [] };
    },
    release: () => {
      released = true;
    },
  };

  await assert.rejects(
    runMigrations({ connect: async () => client }),
    /synthetic migration failure/
  );
  assert.ok(statements.includes("BEGIN"));
  assert.ok(statements.includes("ROLLBACK"));
  assert.ok(
    statements.some((statement) => statement.includes("pg_advisory_unlock"))
  );
  assert.equal(released, true);
});

test("Local migrations are idempotent and safe under concurrent startup", {
  skip,
}, async () => {
  const adminPool = makePool();
  const schema = `migration_${randomUUID().replace(/-/g, "")}`;
  let migrationPool;
  let schemaCreated = false;

  try {
    await adminPool.query(`CREATE SCHEMA ${schema}`);
    schemaCreated = true;
    migrationPool = makePool({ options: `-c search_path=${schema},public` });

    await migrationPool.query(`
      CREATE TABLE app_users (
        id BIGSERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('admin', 'employee')),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await migrationPool.query(
      `INSERT INTO app_users (name, email, password_hash, role)
       VALUES ('legacy-test', 'legacy-test@example.invalid', 'test-only', 'employee')`
    );

    await Promise.all([
      runMigrations(migrationPool),
      runMigrations(migrationPool),
    ]);

    const applied = await migrationPool.query(
      "SELECT version FROM local_schema_migrations ORDER BY version"
    );
    assert.deepEqual(
      applied.rows.map((row) => row.version),
      ["001", "002", "003", "004", "005", "006"]
    );

    const legacyUser = await migrationPool.query(
      "SELECT global_user_id, organization_id, session_epoch FROM app_users WHERE email = $1",
      ["legacy-test@example.invalid"]
    );
    assert.equal(legacyUser.rows[0].global_user_id, null);
    assert.equal(legacyUser.rows[0].organization_id, null);
    assert.equal(legacyUser.rows[0].session_epoch, "0");

    const organizationOne = randomUUID();
    const organizationTwo = randomUUID();
    const branchOne = randomUUID();
    const branchTwo = randomUUID();
    const deviceTwo = randomUUID();
    const globalUserId = randomUUID();
    const releaseId = randomUUID();
    await migrationPool.query(
      `INSERT INTO organizations (id, name) VALUES
       ($1, 'Organization One'), ($2, 'Organization Two')`,
      [organizationOne, organizationTwo]
    );
    await migrationPool.query(
      `INSERT INTO branches (id, organization_id, code, name, business_timezone)
       VALUES ($1, $2, 'one', 'Branch One', 'Asia/Makassar'),
              ($3, $4, 'two', 'Branch Two', 'Asia/Makassar')`,
      [branchOne, organizationOne, branchTwo, organizationTwo]
    );
    await migrationPool.query(
      `UPDATE app_users SET global_user_id = $1, organization_id = $2
       WHERE email = 'legacy-test@example.invalid'`,
      [globalUserId, organizationTwo]
    );
    await migrationPool.query(
      `INSERT INTO cashier_devices (id, branch_id, label, status)
       VALUES ($1, $2, 'Test Device', 'active')`,
      [deviceTwo, branchTwo]
    );

    const grant = (organizationId, branchId) =>
      migrationPool.query(
        `INSERT INTO user_branch_grants (
           organization_id, global_user_id, branch_id, role, permissions,
           revision, auth_epoch, valid_from, offline_valid_until, signed_payload
         ) VALUES ($1, $2, $3, 'employee', '[]', 1, 0, NOW(), NOW() + INTERVAL '24 hours', $4)`,
        [organizationId, globalUserId, branchId, Buffer.from("signed-test-grant")]
      );
    await assert.rejects(
      grant(organizationOne, branchOne),
      { code: "23503" }
    );
    await grant(organizationTwo, branchTwo);

    const release = (id, version) =>
      migrationPool.query(
        `INSERT INTO configuration_releases (
           release_id, organization_id, branch_id, version, schema_version,
           payload, payload_sha256, signature, published_at
         ) VALUES ($1, $2, $3, $4, 1, '{}', $5, $6, NOW())`,
        [
          id,
          organizationTwo,
          branchTwo,
          version,
          Buffer.alloc(32, 1),
          Buffer.from("signed-test-release"),
        ]
      );
    await release(releaseId, 1);
    await assert.rejects(release(randomUUID(), 1), { code: "23505" });
    await assert.rejects(
      migrationPool.query(
        "UPDATE configuration_releases SET version = 2 WHERE release_id = $1",
        [releaseId]
      ),
      /Configuration releases are immutable/
    );

    await assert.rejects(
      migrationPool.query(
        `INSERT INTO billing_sessions (
           id, table_id, relay_number, location, status, cashier_name,
           customer_name, payment_type, payment_option, pricing_snapshot,
           billing_rule_snapshot, started_at, organization_id, branch_id,
           device_id
         ) VALUES ($1, 'cross-branch-test', 1, 'vip2', 'starting', 'test',
                   'test', 'tunai', 'now', '{}', '{}', NOW(), $2, $3, $4)`,
        [randomUUID(), organizationOne, branchOne, deviceTwo]
      ),
      { code: "23503" }
    );

    const transactionColumns = await migrationPool.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = 'transactions'
         AND column_name IN ('organization_id', 'branch_id', 'device_id',
           'global_user_id', 'configuration_release_id')`,
      [schema]
    );
    assert.equal(transactionColumns.rowCount, 5);
    const nullableLegacyColumns = await migrationPool.query(
      `SELECT column_name, is_nullable FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = 'transactions'
         AND column_name IN ('organization_id', 'branch_id', 'device_id',
           'global_user_id', 'configuration_release_id')`,
      [schema]
    );
    assert.ok(nullableLegacyColumns.rows.every((row) => row.is_nullable === "YES"));

    await Promise.all([
      runMigrations(migrationPool),
      runMigrations(migrationPool),
    ]);
    const afterRetry = await migrationPool.query(
      "SELECT count(*)::integer AS count FROM local_schema_migrations"
    );
    assert.equal(afterRetry.rows[0].count, 6);

    await migrationPool.query(
      "UPDATE local_schema_migrations SET checksum = 'corrupt' WHERE version = '004'"
    );
    await assert.rejects(
      runMigrations(migrationPool),
      /Applied migration .* has changed/
    );
  } finally {
    if (migrationPool) {
      await migrationPool.end();
    }
    if (schemaCreated) {
      await adminPool.query(`DROP SCHEMA ${schema} CASCADE`);
    }
    await adminPool.end();
  }
});
