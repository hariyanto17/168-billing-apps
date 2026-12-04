const path = require("node:path");

const root = __dirname;

module.exports = {
  apps: [
    {
      name: "local-be",
      script: "node",
      args: "dist/local-be/src/app.js",
      cwd: path.join(root, "local-be"),
      env: {
        NODE_ENV: "development",
        SERVER_PORT: 4000,
        SERVER_HOST: "127.0.0.1",
        LOCAL_FE_ORIGIN: "http://localhost:3000",
        PGHOST: "127.0.0.1",
        PGPORT: 5432,
        PGDATABASE: "api_relay_auth",
        PGUSER: "api_relay_app",
      },
      exp_backoff_restart_delay: 100,
      max_restarts: 10,
    },
    {
      name: "local-fe",
      script: "yarn",
      args: "dev -H 127.0.0.1",
      cwd: path.join(root, "local-fe"),
      env: {
        NODE_ENV: "development",
        NEXT_PUBLIC_API_URL: "http://localhost:4000/api",
        NEXT_PUBLIC_SOCKET_VIP2_URL: "http://localhost:4000",
      },
      exp_backoff_restart_delay: 100,
      max_restarts: 10,
    },
    {
      name: "cloud-be",
      script: "node",
      args: "dist/cloud-be/src/app.js",
      cwd: path.join(root, "cloud-be"),
      env: {
        NODE_ENV: "development",
        SERVER_PORT: 4040,
        SERVER_HOST: "127.0.0.1",
        CLOUD_FE_ORIGIN: "http://localhost:3030",
        PGHOST: "127.0.0.1",
        PGPORT: 5432,
        PGDATABASE: "api_relay_cloud_test",
        PGUSER: "api_relay_app",
      },
      exp_backoff_restart_delay: 100,
      max_restarts: 10,
    },
    {
      name: "cloud-fe",
      script: "yarn",
      args: "dev -H 127.0.0.1 -p 3030",
      cwd: path.join(root, "cloud-fe"),
      env: {
        NODE_ENV: "development",
        NEXT_PUBLIC_API_URL: "http://localhost:4040/api",
      },
      exp_backoff_restart_delay: 100,
      max_restarts: 10,
    },
  ],
};
