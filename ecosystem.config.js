module.exports = {
    apps: [{
        name: "billiard-be",
        script: "yarn",
        args: "start",
        env: {
            PORT: 2104,
            HOST: "0.0.0.0"
        },
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        error_file: "./logs/err.log",
        cwd: "/home/ps/168ps/apps/backend"
    },
    {
        name: "billiard-fe",
        script: "yarn",
        args: "start -H 0.0.0.0 -p 3000",
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        error_file: "./logs/err.log",
        cwd: "/home/ps/168ps/apps/frontend"
    }]
}