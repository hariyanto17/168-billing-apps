const { spawnSync } = require("node:child_process");
const path = require("node:path");

const allowedDatabases = new Set(["api_relay_local_auth_test"]);

const deployPrismaTestSchema = (database, schema) => {
  if (
    !allowedDatabases.has(database) ||
    !/^[a-z][a-z0-9_]*$/.test(schema)
  ) {
    throw new Error("Prisma test migrations require an isolated Local test schema.");
  }

  const result = spawnSync(
    process.execPath,
    [path.resolve(__dirname, "../../node_modules/prisma/build/index.js"), "migrate", "deploy"],
    {
      cwd: path.resolve(__dirname, "../.."),
      env: {
        ...process.env,
        NODE_ENV: "test",
        PGDATABASE: database,
        PGSCHEMA: schema,
        PGOPTIONS: `-c search_path=${schema},public`,
      },
      encoding: "utf8",
    }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`Prisma migration deployment failed for Local test schema ${schema}.`);
  }
};

module.exports = { deployPrismaTestSchema };
