const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  createSeededTables,
} = require("../dist/cloud-be/src/services/configurationService");
const { MAX_TABLE_COUNT } = require("../dist/cloud-be/src/config/constants");

test("seeded table identities are stable, branch-scoped, and within the configured limit", () => {
  const branchId = "624179bd-f573-4f17-8b9b-3b678aedf2ca";
  const tables = createSeededTables(branchId);

  assert.equal(tables.length, MAX_TABLE_COUNT);
  assert.deepEqual(
    tables.map((table) => table.switch),
    Array.from({ length: MAX_TABLE_COUNT }, (_, index) => index + 1)
  );
  assert.deepEqual(tables, createSeededTables(branchId));
  assert.notEqual(
    tables[0].id,
    createSeededTables("4b72251b-0237-4cbc-8b5a-01214c243e7b")[0].id
  );
  assert.equal(new Set(tables.map((table) => table.id)).size, tables.length);
  assert.ok(
    tables.every((table) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        table.id
      )
    )
  );
});
