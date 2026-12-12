const assert = require("node:assert/strict");
const { createHash, randomUUID } = require("node:crypto");
const { readFileSync, readdirSync } = require("node:fs");
const path = require("node:path");
const { after, test } = require("node:test");
const { prisma } = require("../dist/local-be/src/db/prisma");

const expectedTables = [
  "billing_sessions",
  "transactions",
  "transaction_outbox",
  "local_installation",
  "configuration_releases",
  "active_configuration",
  "local_authorization_state",
  "local_user_authorizations",
  "payments",
  "local_product_categories",
  "local_products",
  "local_product_inventory_movements",
  "local_product_sales",
  "local_product_sale_items",
  "local_product_payments",
  "local_product_sync_state",
];
const expectedConstraints = [
  "local_product_inventory_movements_nonzero_delta_check",
  "local_product_payments_type_check",
  "local_product_payments_amount_check",
  "transaction_outbox_event_type_check",
];
const removedTables = [
  "organizations",
  "branches",
  "cashier_devices",
  "sync_nodes",
  "user_branch_grants",
];
const migrationDirectory = path.join(__dirname, "../prisma/migrations");
const migrations = readdirSync(migrationDirectory, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

const requireDevelopmentDatabase = () => {
  assert.equal(process.env.NODE_ENV, "development");
  assert.equal(process.env.PGHOST, "127.0.0.1");
  assert.ok(
    ["api_relay_auth", "api_relay_local_auth_test"].includes(process.env.PGDATABASE),
    "Prisma migration tests must use the approved Local Development or isolated test database."
  );
};

test("Local Prisma migration history matches checked-in migration checksums", async () => {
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

test("Local Prisma schema tables and constraints are present", async () => {
  requireDevelopmentDatabase();
  const [schema] = await prisma.$queryRaw`SELECT current_schema() AS name`;
  const tables = await prisma.$queryRaw`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = ${schema.name}
  `;
  const tableNames = new Set(tables.map((row) => row.table_name));
  for (const tableName of expectedTables) {
    assert.ok(tableNames.has(tableName), `Missing Local table ${tableName}`);
  }
  for (const tableName of removedTables) {
    assert.ok(
      !tableNames.has(tableName),
      `Unexpected legacy Local table ${tableName}`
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
      `Missing Local constraint ${constraintName}`
    );
  }

  const [outboxEventTypeCheck] = await prisma.$queryRaw`
    SELECT pg_get_constraintdef(oid) AS definition
    FROM pg_constraint
    WHERE conname = 'transaction_outbox_event_type_check'
  `;
  assert.match(outboxEventTypeCheck.definition, /transaction\.completed/);
  assert.match(outboxEventTypeCheck.definition, /product_sale\.completed/);

  const removedLocationColumns = await prisma.$queryRaw`
    SELECT table_name
    FROM information_schema.columns
    WHERE table_schema = ${schema.name}
      AND column_name = 'location'
      AND table_name IN ('billing_sessions', 'relay_states', 'transactions')
  `;
  assert.deepEqual(removedLocationColumns, []);
});

test("Local transaction outbox accepts product-sale events", async () => {
  requireDevelopmentDatabase();
  const rollback = new Error("Rollback outbox constraint test.");
  await assert.rejects(
    prisma.$transaction(async (client) => {
      await client.transactionOutbox.create({
        data: {
          eventId: randomUUID(),
          sequence: BigInt(Date.now()) * 1_000_000n,
          eventType: "product_sale.completed",
          schemaVersion: 1,
          aggregateId: randomUUID(),
          aggregateVersion: 1n,
          occurredAt: new Date(),
          payload: { eventType: "product_sale.completed" },
        },
      });
      throw rollback;
    }),
    (error) => error === rollback
  );
});

after(async () => prisma.$disconnect());
