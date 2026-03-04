module.exports = {
    apps: [{
        name: "billiard-be-ps",
        script: "yarn",
        args: "start",
        env: {
            NODE_ENV: "development",
            SERVER_PORT: 3003,
            SERVER_HOST: "0.0.0.0"
        },
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        cwd: "/Users/hari/Documents/168-billing-apps/be-ps"
    }]
}
