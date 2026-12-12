const assert = require("node:assert/strict");
const { test } = require("node:test");

const { getSafePrismaDetails } = require("../dist/cloud-be/src/routes/syncErrorDetails");

test("safe sync error details include PostgreSQL code and constraint without raw values", () => {
  const details = getSafePrismaDetails({
    code: "P2039",
    meta: {
      modelName: "CloudSyncEvent",
      driverAdapterError: {
        name: "DriverAdapterError",
        cause: {
          originalCode: "23505",
          originalMessage: "duplicate key with private-value",
          kind: "UniqueConstraintViolation",
          constraint: { index: "cloud_sync_events_installation_sequence_key" },
          table: "cloud_sync_events",
        },
      },
    },
  });

  assert.deepEqual(details, {
    prismaCode: "P2039",
    modelName: "CloudSyncEvent",
    databaseDriver: "postgres",
    databaseErrorKind: "UniqueConstraintViolation",
    databaseSqlState: "23505",
    databaseErrorMessage: "A unique database constraint was violated.",
    databaseConstraint: "cloud_sync_events_installation_sequence_key",
    databaseTable: "cloud_sync_events",
  });
  assert.equal(JSON.stringify(details).includes("private-value"), false);
});

test("safe sync error details do not expose unrecognized database messages", () => {
  const details = getSafePrismaDetails({
    code: "P2039",
    meta: {
      driverAdapterError: {
        cause: {
          kind: "postgres",
          code: "ZZ999",
          message: "sensitive database message",
        },
      },
    },
  });

  assert.deepEqual(details, {
    prismaCode: "P2039",
    databaseDriver: "postgres",
    databaseSqlState: "ZZ999",
    databaseErrorMessage:
      "The PostgreSQL driver reported a database error; raw message withheld.",
  });
  assert.equal(JSON.stringify(details).includes("sensitive"), false);
});
