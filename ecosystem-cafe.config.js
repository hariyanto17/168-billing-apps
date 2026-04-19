module.exports = {
  apps: [{
    name: "be-cafe",
    script: "./dist/be-cafe/src/app.js",
    cwd: "/home/server/apps/api-relay/be-cafe",
    env: {
      NODE_ENV: "production",
      SERVER_PORT: "3002"
    }
  }]
};