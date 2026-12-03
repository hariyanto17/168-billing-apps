module.exports = {
    apps: [{
        name: "local-be",
        script: "node dist/local-be/src/app.js",
        env: {
            SERVER_PORT: 4000,
            SERVER_HOST: "0.0.0.0"
        },
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        cwd: "/home/cashier/app/api-relay/local-be"
    },
    {
        name: "local-fe",
        script: "yarn",
        args: "start -H 0.0.0.0 -p 3000",
        env: {
            NEXT_PUBLIC_API_URL: "http://192.168.1.57:4000/api",
            NEXT_PUBLIC_SOCKET_VIP2_URL: "http://192.168.1.57:4000"
        },
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        cwd: "/home/cashier/app/api-relay/local-fe"
    },
    {
        name: "frontend",
        script: "yarn",
        args: "start -H 0.0.0.0 -p 3030",
        env: {
            NEXT_PUBLIC_API_URL: "http://192.168.1.57:4000/api",
            NEXT_PUBLIC_SOCKET_VIP2_URL: "http://192.168.1.57:4000"
        },
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        cwd: "/home/cashier/app/api-relay/cloud-fe"
    }]
}
