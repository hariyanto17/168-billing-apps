const assert = require("node:assert/strict");
const { test } = require("node:test");

const {
  lockProductInventorySequence,
} = require("../dist/cloud-be/src/services/productService");

test("product inventory advisory lock returns a Prisma-supported type", async () => {
  let query;
  await lockProductInventorySequence({
    $queryRaw: async (strings) => {
      query = strings.join("");
      return [{ pg_advisory_xact_lock: "" }];
    },
  });

  assert.match(query, /pg_advisory_xact_lock\(/);
  assert.match(query, /\)::text/);
});
