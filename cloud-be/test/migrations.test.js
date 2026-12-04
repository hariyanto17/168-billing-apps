const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { test } = require("node:test");
const { Pool } = require("pg");

const { runMigrations } = require("../dist/cloud-be/src/db/migrate");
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

test("Cloud migration failure rolls back and releases its advisory lock", async () => {
  const statements = [];
  let released = false;
  const client = {
    query: async (sql) => {
      const statement = String(sql);
      statements.push(statement);
      if (statement.includes("SELECT checksum FROM cloud_schema_migrations")) {
        return { rowCount: 0, rows: [] };
      }
      if (statement.includes("CREATE TABLE organizations")) {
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

test("Cloud migrations are idempotent and safe under concurrent startup", {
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
       VALUES ('legacy-test', 'legacy-test@example.invalid', 'test-only', 'admin')`
    );

    await Promise.all([
      runMigrations(migrationPool),
      runMigrations(migrationPool),
    ]);

    const applied = await migrationPool.query(
      "SELECT version FROM cloud_schema_migrations ORDER BY version"
    );
    assert.deepEqual(applied.rows.map((row) => row.version), ["001", "002", "003", "004"]);

    const migratedUser = await migrationPool.query(
      `SELECT global_user_id, organization_id, session_epoch FROM app_users
       WHERE email = $1`,
      ["legacy-test@example.invalid"]
    );
    assert.equal(migratedUser.rows[0].global_user_id, null);
    assert.equal(migratedUser.rows[0].organization_id, null);
    assert.equal(migratedUser.rows[0].session_epoch, "0");

    const organizationOne = randomUUID();
    const organizationTwo = randomUUID();
    const branchOne = randomUUID();
    const branchTwo = randomUUID();
    const syncNodeOne = randomUUID();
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
      `UPDATE app_users
       SET organization_id = $1, global_user_id = $2
       WHERE email = 'legacy-test@example.invalid'`,
      [organizationTwo, randomUUID()]
    );
    const mappedUser = await migrationPool.query(
      `SELECT global_user_id FROM app_users
       WHERE email = 'legacy-test@example.invalid'`
    );
    const globalUserId = mappedUser.rows[0].global_user_id;

    const grant = (organizationId, branchId) =>
      migrationPool.query(
        `INSERT INTO user_branch_grants (
           organization_id, global_user_id, branch_id, role, permissions,
           revision, auth_epoch, valid_from, offline_valid_until
         ) VALUES ($1, $2, $3, 'employee', '[]', 1, 0, NOW(), NOW() + INTERVAL '24 hours')`,
        [organizationId, globalUserId, branchId]
      );
    await assert.rejects(
      grant(organizationOne, branchOne),
      { code: "23503" }
    );
    await grant(organizationTwo, branchTwo);

    await migrationPool.query(
      `INSERT INTO sync_nodes (id, branch_id, status)
       VALUES ($1, $2, 'active')`,
      [syncNodeOne, branchOne]
    );
    const configRelease = (id, organizationId, branchId, version, publisher) =>
      migrationPool.query(
        `INSERT INTO configuration_releases (
           release_id, organization_id, branch_id, version, schema_version,
           payload, payload_sha256, signature, published_by, published_at
         ) VALUES ($1, $2, $3, $4, 1, '{}', $5, $6, $7, NOW())`,
        [
          id,
          organizationId,
          branchId,
          version,
          Buffer.alloc(32, 2),
          Buffer.from("signed-test-release"),
          publisher,
        ]
      );
    await configRelease(releaseId, organizationOne, branchOne, 1, null);
    await assert.rejects(
      configRelease(randomUUID(), organizationOne, branchOne, 1, null),
      { code: "23505" }
    );
    await assert.rejects(
      configRelease(randomUUID(), organizationOne, branchOne, 2, globalUserId),
      { code: "23503" }
    );
    await assert.rejects(
      migrationPool.query(
        `INSERT INTO branch_configuration_acks (
           branch_id, sync_node_id, release_id, applied_at, payload_sha256
         ) VALUES ($1, $2, $3, NOW(), $4)`,
        [branchTwo, syncNodeOne, releaseId, Buffer.alloc(32, 2)]
      ),
      { code: "23503" }
    );
    await migrationPool.query(
      `INSERT INTO branch_configuration_state (
         branch_id, latest_release_id, latest_version
       ) VALUES ($1, $2, 1)`,
      [branchOne, releaseId]
    );

    const indexes = await migrationPool.query(
      `SELECT indexname FROM pg_indexes
       WHERE schemaname = $1 AND indexname = 'sync_nodes_branch_status_idx'`,
      [schema]
    );
    assert.equal(indexes.rowCount, 1);
    await assert.rejects(
      migrationPool.query(
        `INSERT INTO branch_configuration_state (branch_id, latest_version)
         VALUES ($1, 1)`,
        [branchTwo]
      ),
      { code: "23514" }
    );

    await Promise.all([
      runMigrations(migrationPool),
      runMigrations(migrationPool),
    ]);
    const afterRetry = await migrationPool.query(
      "SELECT count(*)::integer AS count FROM cloud_schema_migrations"
    );
    assert.equal(afterRetry.rows[0].count, 4);

    await migrationPool.query(
      "UPDATE cloud_schema_migrations SET checksum = 'corrupt' WHERE version = '002'"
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
