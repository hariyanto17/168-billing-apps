const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync, readdirSync } = require("node:fs");
const path = require("node:path");
const { after, test } = require("node:test");
const { prisma } = require("../dist/cloud-be/src/db/prisma");

const expectedTables = [
  "app_users",
  "cloud_installation",
  "installation_devices",
  "installation_device_keys",
  "configuration_state",
  "configuration_acks",
  "configuration_releases",
  "device_enrollments",
  "cloud_sync_events",
  "cloud_transactions",
  "product_categories",
  "products",
  "product_price_history",
  "product_inventory_movements",
  "cloud_product_sales",
  "cloud_product_sale_items",
  "cloud_product_payments",
];
const expectedConstraints = [
  "product_inventory_movements_nonzero_delta_check",
  "product_inventory_movements_type_check",
  "cloud_transactions_payment_type_check",
  "cloud_product_payments_type_check",
  "cloud_product_payments_amount_check",
  "cloud_sync_events_event_type_check",
];
const removedTables = ["organizations", "branches"];
const migrationDirectory = path.join(__dirname, "../prisma/migrations");
const migrations = readdirSync(migrationDirectory, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

const runDatabaseTests = process.env.RUN_CLOUD_MIGRATION_TESTS === "1";
if (
  runDatabaseTests &&
  (
    process.env.NODE_ENV !== "development" ||
    process.env.PGHOST !== "127.0.0.1" ||
    !["api_relay_cloud_test", "api_relay_cloud_auth_test"].includes(
      process.env.PGDATABASE
    )
  )
) {
  throw new Error(
    "Cloud migration tests require an approved local Development or isolated test database."
  );
}
const databaseTestOptions = runDatabaseTests
  ? {}
  : {
      skip:
        "Set RUN_CLOUD_MIGRATION_TESTS=1 with an approved local Cloud test database.",
    };

const requireDevelopmentDatabase = () => {
  assert.equal(process.env.NODE_ENV, "development");
  assert.equal(process.env.PGHOST, "127.0.0.1");
  assert.ok(
    ["api_relay_cloud_test", "api_relay_cloud_auth_test"].includes(process.env.PGDATABASE),
    "Prisma migration tests must use the approved Cloud Development or isolated test database."
  );
};

test("Cloud sync event type migration permits table and product sale events", () => {
  const migration = readFileSync(
    path.join(
      migrationDirectory,
      "20261212204000_allow_product_sale_sync_event_type",
      "migration.sql"
    ),
    "utf8"
  );
  assert.match(
    migration,
    /DROP CONSTRAINT IF EXISTS "cloud_sync_events_event_type_check"/
  );
  assert.match(
    migration,
    /CHECK\s*\("event_type"\s+IN\s*\('transaction\.completed',\s*'product_sale\.completed'\)\)/
  );
});

test("Cloud event sequence migration removes only the sequence uniqueness index", () => {
  const migration = readFileSync(
    path.join(
      migrationDirectory,
      "20261212211500_make_sync_sequence_non_unique",
      "migration.sql"
    ),
    "utf8"
  );
  assert.match(
    migration,
    /DROP CONSTRAINT IF EXISTS "cloud_sync_events_installation_sequence_key"/
  );
  assert.match(
    migration,
    /DROP INDEX IF EXISTS "cloud_sync_events_installation_sequence_key"/
  );
  assert.doesNotMatch(migration, /DELETE\s+FROM|UPDATE\s+/i);
  assert.doesNotMatch(
    migration,
    /cloud_sync_events_installation_aggregate_version_key/
  );
});

test("Cloud Prisma migration history matches checked-in migration checksums", databaseTestOptions, async () => {
  requireDevelopmentDatabase();
  const rows = await prisma.$queryRaw`
    SELECT migration_name, checksum, finished_at, rolled_back_at
    FROM "_prisma_migrations"
    ORDER BY migration_name
  `;
  assert.equal(rows.length, migrations.length);

  for (const migrationName of migrations) {
    const sql = readFileSync(
      path.join(migrationDirectory, migrationName, "migration.sql"),
      "utf8"
    );
    const expectedChecksum = createHash("sha256").update(sql).digest("hex");
    const applied = rows.find((row) => row.migration_name === migrationName);
    assert.ok(applied, `Missing Prisma migration ${migrationName}`);
    assert.equal(applied.checksum, expectedChecksum);
    assert.ok(applied.finished_at);
    assert.equal(applied.rolled_back_at, null);
  }
});

test("Cloud Prisma schema tables and constraints are present", databaseTestOptions, async () => {
  requireDevelopmentDatabase();
  const [schema] = await prisma.$queryRaw`SELECT current_schema() AS name`;
  const tables = await prisma.$queryRaw`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = ${schema.name}
  `;
  const tableNames = new Set(tables.map((row) => row.table_name));
  for (const tableName of expectedTables) {
    assert.ok(tableNames.has(tableName), `Missing Cloud table ${tableName}`);
  }
  for (const tableName of removedTables) {
    assert.ok(
      !tableNames.has(tableName),
      `Unexpected legacy Cloud table ${tableName}`
    );
  }

  const constraints = await prisma.$queryRaw`
    SELECT conname
    FROM pg_constraint
    WHERE connamespace = ${schema.name}::regnamespace
  `;
  const constraintNames = new Set(constraints.map((row) => row.conname));
  for (const constraintName of expectedConstraints) {
    assert.ok(
      constraintNames.has(constraintName),
      `Missing Cloud constraint ${constraintName}`
    );
  }

  const paymentTypeChecks = await prisma.$queryRaw`
    SELECT conname, pg_get_constraintdef(oid) AS definition
    FROM pg_constraint
    WHERE connamespace = ${schema.name}::regnamespace
      AND conname IN (
        'cloud_transactions_payment_type_check',
        'cloud_product_payments_type_check'
      )
  `;
  assert.equal(paymentTypeChecks.length, 2);
  for (const { definition } of paymentTypeChecks) {
    assert.match(definition, /transfer/);
    assert.doesNotMatch(definition, /qris/);
  }
  assert.ok(
    !constraintNames.has("cloud_product_sale_items_product_id_fkey"),
    "Product sale snapshots must not require a live catalog product."
  );

  const indexes = await prisma.$queryRaw`
    SELECT indexname
    FROM pg_indexes
    WHERE schemaname = ${schema.name}
      AND tablename = 'cloud_sync_events'
  `;
  const indexNames = new Set(indexes.map((row) => row.indexname));
  assert.ok(
    !indexNames.has("cloud_sync_events_installation_sequence_key"),
    "Sync event sequence must not be a unique identity."
  );
  assert.ok(
    indexNames.has("cloud_sync_events_installation_aggregate_version_key"),
    "Aggregate/version uniqueness must remain enforced."
  );

  const removedLocationColumns = await prisma.$queryRaw`
    SELECT table_name
    FROM information_schema.columns
    WHERE table_schema = ${schema.name}
      AND column_name = 'location'
      AND table_name = 'cloud_transactions'
  `;
  assert.deepEqual(removedLocationColumns, []);
});

after(async () => prisma.$disconnect());
