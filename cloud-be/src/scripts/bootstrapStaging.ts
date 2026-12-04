import "dotenv/config";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import dotenv from "dotenv";
import { isStagingBootstrapConfirmed } from "./bootstrapTarget";

const cloudBeDirectory = resolve(__dirname, "../../../../");
dotenv.config({ path: resolve(cloudBeDirectory, ".env"), quiet: true });
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const required = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} must be explicitly provided.`);
  return value;
};

const bootstrapStaging = (): void => {
  if (!isStagingBootstrapConfirmed()) {
    throw new Error(
      "Staging bootstrap requires NODE_ENV=production, CLOUD_ENVIRONMENT=staging, the approved staging database/host/user, matching confirmations, and no PGSCHEMA."
    );
  }

  const ids = [
    required("CLOUD_BOOTSTRAP_ORGANIZATION_ID"),
    required("CLOUD_BOOTSTRAP_BRANCH_ID"),
    required("CLOUD_BOOTSTRAP_ADMIN_GLOBAL_USER_ID"),
  ];
  if (!ids.every((id) => uuidPattern.test(id))) {
    throw new Error("Staging organization, branch, and administrator IDs must be UUIDs.");
  }
  const email = required("CLOUD_BOOTSTRAP_ADMIN_EMAIL");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("CLOUD_BOOTSTRAP_ADMIN_EMAIL is invalid.");
  }
  required("CLOUD_BOOTSTRAP_ORGANIZATION_NAME");
  required("CLOUD_BOOTSTRAP_BRANCH_CODE");
  required("CLOUD_BOOTSTRAP_BRANCH_NAME");
  const timezone = required("BUSINESS_TIMEZONE");
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: timezone });
  } catch {
    throw new Error("BUSINESS_TIMEZONE is invalid.");
  }

  const env = {
    ...process.env,
    CLOUD_STAGING_BOOTSTRAP_FLOW: "1",
  };
  for (const script of [
    "createInitialAccounts.js",
    "bootstrapOrganization.js",
  ]) {
    const result = spawnSync(process.execPath, [resolve(__dirname, script)], {
      cwd: cloudBeDirectory,
      env,
      stdio: "inherit",
    });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(
        `Staging bootstrap step ${script} failed${result.signal ? ` (${result.signal})` : ""}.`
      );
    }
  }
};

try {
  bootstrapStaging();
  console.info("Staging administrator provisioning completed.");
} catch (error: unknown) {
  console.error(
    `[Staging bootstrap] Failed (${error instanceof Error ? error.message : "unknown error"}).`
  );
  process.exitCode = 1;
}
