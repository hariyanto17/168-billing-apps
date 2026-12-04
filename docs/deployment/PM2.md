# PM2 Process Management

Version: 1.0
Last updated: 2026-12-04

## Configuration present in the repository

The only ecosystem file is
[`ecosystem.config.js`](../../ecosystem.config.js). It defines all four
Development applications, not a Cloud-only production stack.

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

No production PM2 process file, production user, working directory, log-file
override, or PM2 version is supplied by the repository. Do not overwrite or
replace a server's existing PM2 configuration. Prepare and review a
production-specific configuration with placeholders resolved by the server
owner before release.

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
server. Use a production-specific PM2 config that sets `NODE_ENV=production`,
the approved production API origin, and loopback bind addresses. Do not rely on
the development ecosystem's values.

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
