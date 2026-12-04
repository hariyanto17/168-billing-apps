# PM2 Process Management

Version: 1.0
Last updated: 2026-12-04

## Configuration present in the repository

[`ecosystem.config.js`](../../ecosystem.config.js) defines all four
Development applications, not a Cloud-only staging stack. A separate
[`ecosystem.staging.example.config.js`](../../ecosystem.staging.example.config.js)
is a Cloud-only staging template; it is not connected to a server and has not
been started.

| PM2 name | Script/args | Bind/port | Environment notes |
|---|---|---|---|
| `cloud-be` | `node dist/cloud-be/src/app.js` | `127.0.0.1:4040` | `NODE_ENV=development`, `CLOUD_FE_ORIGIN=http://localhost:3030`, Development database `api_relay_cloud_test`, role `api_relay_app`. |
| `cloud-fe` | `yarn dev -H 127.0.0.1 -p 3030` | `127.0.0.1:3030` | `NODE_ENV=development`, API URL `http://localhost:4040/api`. |
| `local-be` | `node dist/local-be/src/app.js` | `127.0.0.1:4000` | Local Development database; not part of Cloud deployment. |
| `local-fe` | `yarn dev -H 127.0.0.1` | `127.0.0.1:3000` | Local application; not part of Cloud deployment. |

The Cloud FE process uses the Next.js development server, and both Cloud
processes set `NODE_ENV=development`. The BE script runs compiled output but
still points to the Development database. **Never start this ecosystem file on
a public production server.**

No live staging PM2 process, staging user, working directory, log-file
override, or PM2 version has been inspected. The staging template requires
`ALVARO_CLOUD_FE_PORT` and `ALVARO_CLOUD_BE_PORT`; it refuses to load unless
both are supplied as valid, distinct port numbers. Set them only after
checking availability on the target Ubuntu server. Do not overwrite or replace
a server's existing PM2 configuration.

## Start scripts defined by the packages

From `cloud-be/`, `npm start` runs:

```text
node dist/cloud-be/src/app.js
```

From `cloud-fe/`, `yarn start` runs:

```text
next start -p 3030
```

These are package scripts; they have not been tested under PM2 on the target
server. Use the staging example only after checking ports and reviewing the
live PM2/systemd state. It runs with `NODE_ENV=production` for optimized
Next.js behavior and Secure cookies, but points only to staging hostnames. The
Cloud FE's `NEXT_PUBLIC_API_URL` must be set to
`https://alvaro-api.planetsinemaid.com` before building; setting it only in
PM2 at runtime cannot change an already-built frontend.

## Port allocation before deployment

The preferred ports are Cloud FE `3030` and Cloud BE `4040`; neither is
verified available on the target server. Before starting either process:

1. Inspect the listening sockets and existing owners on Ubuntu, for example
   with `sudo ss -ltnp`.
2. Inspect `pm2 status` and relevant systemd services; do not terminate or
   alter an existing process to free a port.
3. Use a free preferred port where available. If occupied, select a different
   confirmed-free port and export it as `ALVARO_CLOUD_FE_PORT` or
   `ALVARO_CLOUD_BE_PORT`.
4. Use the same selected value in the PM2 config, Cloudflare Tunnel origin,
   and internal health-check command. Keep the public hostnames and the
   frontend's public API origin unchanged.

The staging template binds both processes to `127.0.0.1`. It contains no
database password or signing key; inject Cloud BE database/auth secrets through
the protected server environment or its ignored `.env` file.
Do not use this staging template for production; production hostnames and a
production-specific configuration have not been provided.

## Routine PM2 commands

These commands operate on an existing PM2 daemon/process list; inspect
`pm2 status` first and confirm process names before restarting:

```bash
pm2 status
pm2 describe cloud-be
pm2 logs cloud-be --lines 200
pm2 logs cloud-fe --lines 200
pm2 restart cloud-be
pm2 restart cloud-fe
pm2 stop cloud-be
pm2 stop cloud-fe
```

The process names above are present in the repository ecosystem file. They may
differ on a server; use the audited server names there.

PM2's default logs are under the PM2 user's `~/.pm2/logs/` directory unless
the server configuration overrides them. The Cloud BE also has a Winston
rotating file logger at `cloud-be/logs/` for the transaction-helper warnings
that use it; the code config rotates hourly, up to 20 MB, and retains 14 days.
That path is relative to the Cloud BE working directory.

## Startup on reboot

Run PM2 under a dedicated non-root service account. After the approved
production apps are running and verified:

```bash
pm2 startup
```

Review the command PM2 prints. It may require administrator privileges and a
Node binary path; do not run it blindly or replace an existing systemd unit.
After installing the reviewed startup unit and confirming the correct process
list:

```bash
pm2 save
```

After Node/PM2 upgrades, audit and refresh the startup integration using the
server's documented procedure. The generated systemd user, home directory,
service name, and executable path must be confirmed on the target server.

## Monitoring and restart behavior

The repository ecosystem uses exponential restart delay and a maximum restart
count of 10 for each process. It does not define production health checks or
custom log paths. Cloud BE startup validates auth secrets, connects to
PostgreSQL, and only then listens; inspect startup errors in PM2 logs.

PM2 commands are operations against the server's process list. Do not use
`pm2 delete all`, `pm2 flush`, or ecosystem-wide stop/restart commands without
first reviewing their impact on unrelated server workloads.

Official reference: [PM2 documentation](https://pm2.keymetrics.io/docs/usage/pm2-doc-single-page/).
