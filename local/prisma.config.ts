import { config as loadDotEnv } from "dotenv";
import { defineConfig } from "prisma/config";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const configDirectory = dirname(fileURLToPath(import.meta.url));
loadDotEnv({ path: resolve(configDirectory, ".env"), quiet: true });

const database = process.env.PGDATABASE;
const host = process.env.PGHOST;
const port = process.env.PGPORT;
const user = process.env.PGUSER;
const schema = process.env.PGSCHEMA;

if (!database || !host || !port || !user) {
  throw new Error("Local Prisma requires PGHOST, PGPORT, PGDATABASE, and PGUSER.");
}

if (
  schema &&
  (process.env.NODE_ENV !== "test" || !/^[a-z][a-z0-9_]*$/.test(schema))
) {
  throw new Error("PGSCHEMA is only supported for isolated test schemas.");
}

if (
  process.env.NODE_ENV === "development" &&
  (
    host !== "127.0.0.1" ||
    !["api_relay_auth", "api_relay_auth_shadow"].includes(database)
  )
) {
  throw new Error("Local Development migrations must target api_relay_auth or its shadow on 127.0.0.1.");
}

const databaseUrl = (databaseName: string): string => {
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error("PGPORT must be a valid port.");
  }

  const url = new URL("postgresql://localhost");
  url.username = user;
  if (process.env.PGPASSWORD !== undefined) {
    url.password = process.env.PGPASSWORD;
  }
  url.port = port;
  url.pathname = `/${databaseName}`;
  if (schema) {
    url.searchParams.set("schema", schema);
  }

  if (host.startsWith("/")) {
    url.searchParams.set("host", host);
  } else {
    url.hostname = host;
  }

  return url.toString();
};

const isDevelopment = process.env.NODE_ENV === "development";

export default defineConfig({
  schema: resolve(configDirectory, "prisma/schema.prisma"),
  migrations: {
    path: resolve(configDirectory, "prisma/migrations"),
  },
  datasource: {
    url: databaseUrl(database),
    ...(isDevelopment
      ? { shadowDatabaseUrl: databaseUrl(`${database}_shadow`) }
      : {}),
  },
});
