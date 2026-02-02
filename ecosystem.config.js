module.exports = {
    apps: [{
        name: "billiard-be",
        script: "yarn",
        args: "start",
        env: {
            PORT: 1997,
            HOST: "0.0.0.0"
        },
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        cwd: "/home/cashier/Documents/168-billing-apps/backend"
    },
    {
        name: "billiard-fe",
        script: "yarn",
        args: "start -H 0.0.0.0 -p 3000",
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        cwd: "/home/cashier/Documents/168-billing-apps/frontend"
    },
    {
        name: "billiard-vip-1",
        script: "yarn",
        args: "start",
        env: {
            PORT: 1168,
            HOST: "0.0.0.0"
        },
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        cwd: "/home/cashier/Documents/168-billing-apps/backend-vip-1"
    }]
}