const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { test } = require("node:test");

const stagingEnvironment = {
  NODE_ENV: "production",
  CLOUD_ENVIRONMENT: "staging",
  PGHOST: "127.0.0.1",
  PGPORT: "5432",
  PGDATABASE: "api_relay_cloud",
  PGUSER: "ticketing_app",
};

test("staging bootstrap rejects a non-staging database before connecting", () => {
  const result = spawnSync(
    process.execPath,
    [path.resolve(__dirname, "../dist/cloud-be/src/scripts/bootstrapStaging.js")],
    {
      cwd: path.resolve(__dirname, ".."),
      env: {
        ...process.env,
        ...stagingEnvironment,
        PGDATABASE: "api_relay_cloud_test",
      },
      encoding: "utf8",
    }
  );

  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /requires database api_relay_cloud/);
});

test("the legacy account seeder rejects a production staging target", () => {
  const result = spawnSync(
    process.execPath,
    [path.resolve(__dirname, "../dist/cloud-be/src/scripts/createInitialAccounts.js")],
    {
      cwd: path.resolve(__dirname, ".."),
      env: {
        ...process.env,
        ...stagingEnvironment,
      },
      encoding: "utf8",
    }
  );

  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /explicitly confirmed staging workflow/);
});
