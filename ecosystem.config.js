module.exports = {
    apps: [{
        name: "be-vip2",
        script: "node dist/be-vip2/src/app.js",
        env: {
            PORT: 3002,
            HOST: "0.0.0.0"
        },
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        cwd: "/home/cashier/app/api-relay/be-vip2"
    },
    {
        name: "fe-vip2",
        script: "yarn",
        args: "start -H 0.0.0.0 -p 3000",
        env: {
            NEXT_PUBLIC_VIP1_BACKEND_URL: "http://192.168.1.57:3001",
            NEXT_PUBLIC_SOCKET_VIP1_URL: "http://192.168.1.57:3001",
            NEXT_PUBLIC_SOCKET_VIP2_URL: "http://192.168.1.57:3002"
        },
        exp_backoff_restart_delay: 100,
        max_restarts: 10,
        cwd: "/home/cashier/app/api-relay/frontend-employee"
    }]
}
