const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { test } = require("node:test");
const {
  isStagingBootstrapConfirmed,
  isStagingBootstrapTarget,
} = require("../dist/cloud-be/src/scripts/bootstrapTarget");

const stagingEnvironment = {
  NODE_ENV: "production",
  CLOUD_ENVIRONMENT: "staging",
  PGHOST: "127.0.0.1",
  PGPORT: "5432",
  PGDATABASE: "api_relay_cloud",
  PGUSER: "ticketing_app",
  CLOUD_STAGING_BOOTSTRAP_CONFIRM: "api_relay_cloud",
  CLOUD_STAGING_DATABASE_HOST_CONFIRM: "127.0.0.1",
};

test("staging bootstrap requires the exact staging environment and database confirmation", () => {
  assert.equal(isStagingBootstrapConfirmed(stagingEnvironment), true);

  for (const [name, value] of [
    ["NODE_ENV", "development"],
    ["CLOUD_ENVIRONMENT", "production"],
    ["PGDATABASE", "api_relay_cloud_test"],
    ["CLOUD_STAGING_BOOTSTRAP_CONFIRM", "wrong-database"],
    ["CLOUD_STAGING_DATABASE_HOST_CONFIRM", "wrong-host"],
    ["PGHOST", ""],
    ["PGHOST", "localhost"],
    ["PGPORT", "invalid"],
    ["PGUSER", "api_relay_app"],
    ["PGSCHEMA", "public"],
  ]) {
    assert.equal(
      isStagingBootstrapConfirmed({ ...stagingEnvironment, [name]: value }),
      false,
      `${name} must reject the staging bootstrap`
    );
  }
});

test("the bootstrap child flow requires its private orchestration marker", () => {
  assert.equal(isStagingBootstrapTarget(stagingEnvironment), false);
  assert.equal(
    isStagingBootstrapTarget({
      ...stagingEnvironment,
      CLOUD_STAGING_BOOTSTRAP_FLOW: "1",
    }),
    true
  );
});

test("the legacy account seeder rejects staging when run outside the wrapper", () => {
  const env = {
    ...process.env,
    ...stagingEnvironment,
  };
  delete env.CLOUD_STAGING_BOOTSTRAP_FLOW;
  const result = spawnSync(
    process.execPath,
    [path.resolve(__dirname, "../dist/cloud-be/src/scripts/createInitialAccounts.js")],
    {
      cwd: path.resolve(__dirname, ".."),
      env,
      encoding: "utf8",
    }
  );

  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /explicitly confirmed staging workflow/);
});

test("the staging bootstrap wrapper refuses an unconfirmed database before spawning steps", () => {
  const result = spawnSync(
    process.execPath,
    [path.resolve(__dirname, "../dist/cloud-be/src/scripts/bootstrapStaging.js")],
    {
      cwd: path.resolve(__dirname, ".."),
      env: {
        ...process.env,
        ...stagingEnvironment,
        CLOUD_STAGING_BOOTSTRAP_CONFIRM: "wrong-database",
      },
      encoding: "utf8",
    }
  );

  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /matching confirmations/);
});
