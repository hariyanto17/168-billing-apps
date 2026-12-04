const path = require("node:path");

const root = __dirname;

const requireVerifiedPort = (name) => {
  const rawPort = process.env[name];
  const port = Number(rawPort);
  if (!rawPort || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `${name} must be set to a port verified as available on the target server.`
    );
  }
  return port;
};

const cloudFePort = requireVerifiedPort("ALVARO_CLOUD_FE_PORT");
const cloudBePort = requireVerifiedPort("ALVARO_CLOUD_BE_PORT");
if (cloudFePort === cloudBePort) {
  throw new Error("Cloud FE and Cloud BE must use different internal ports.");
}

const nextCli = path.join(
  root,
  "cloud-fe",
  "node_modules",
  "next",
  "dist",
  "bin",
  "next"
);

module.exports = {
  apps: [
    {
      name: "alvaro-staging-cloud-be",
      script: "node",
      args: "dist/cloud-be/src/app.js",
      cwd: path.join(root, "cloud-be"),
      env_staging: {
        NODE_ENV: "production",
        SERVER_HOST: "127.0.0.1",
        SERVER_PORT: String(cloudBePort),
        CLOUD_FE_ORIGIN: "https://alvaro.planetsinemaid.com",
      },
    },
    {
      name: "alvaro-staging-cloud-fe",
      script: "node",
      args: `${JSON.stringify(nextCli)} start --hostname 127.0.0.1 --port ${cloudFePort}`,
      cwd: path.join(root, "cloud-fe"),
      env_staging: {
        NODE_ENV: "production",
        NEXT_PUBLIC_API_URL: "https://alvaro-api.planetsinemaid.com",
      },
    },
  ],
};
