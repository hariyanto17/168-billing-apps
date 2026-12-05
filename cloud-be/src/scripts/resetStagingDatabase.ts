import "dotenv/config";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const guardStaging = (): void => {
  if (
    process.env.NODE_ENV !== "production" ||
    process.env.CLOUD_ENVIRONMENT !== "staging" ||
    process.env.PGHOST !== "127.0.0.1" ||
    process.env.PGPORT !== "5432" ||
    process.env.PGDATABASE !== "api_relay_cloud"
  ) {
    throw new Error(
      "Staging reset requires production mode, staging confirmation, and database api_relay_cloud on 127.0.0.1:5432."
    );
  }
};

guardStaging();

const result = spawnSync(
  "npx",
  ["prisma", "migrate", "reset", "--force"],
  {
    cwd: resolve(__dirname, "../.."),
    env: process.env,
    stdio: "inherit",
  }
);
if (result.error) throw result.error;
if (result.status !== 0) {
  process.exit(result.status ?? 1);
}
