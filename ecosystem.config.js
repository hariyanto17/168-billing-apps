module.exports = {
    apps: [{
        name: "billiard-be-vip2",
        script: "yarn",
        args: "start",
        env: {
            PORT: 30002,
            HOST: "0.0.0.0"
        },
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        cwd: "/Users/hari/Documents/168-billing-apps/be-vip2"
    },
    {
        name: "billiard-fe",
        script: "yarn",
        args: "start -H 0.0.0.0 -p 3000",
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        cwd: "/Users/hari/Documents/168-billing-apps/frontend"
    }]
}
