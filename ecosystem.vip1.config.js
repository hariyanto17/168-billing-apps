module.exports = {
    apps: [{
        name: "billiard-be-vip1",
        script: "yarn",
        args: "start",
        env: {
            PORT: 3001,
            HOST: "0.0.0.0"
        },
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        cwd: "/Users/hari/Documents/168-billing-apps/be-vip1"
    }]
}
