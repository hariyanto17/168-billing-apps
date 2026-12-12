# Cloud Troubleshooting

Version: 1.0
Last updated: 2026-12-04

Inspect the live server and environment before changing configuration. Never
paste credentials, private keys, cookies, activation tokens, or tunnel
credentials into logs or reports.

| Symptom | Checks | Safe response |
|---|---|---|
| Cloud BE exits at startup | Check `pm2 logs cloud-be`; verify `NODE_ENV`, `JWT_SECRET`, RSA private-key format, and required `PGHOST`/`PGDATABASE`/`PGUSER`. | Correct the protected production environment. Do not print secret values. Confirm the app is not using the development ecosystem. |
| Prisma cannot connect | Confirm the selected host, port, DB name, DB role, private network path, and DB state. Check `pg_isready` using approved credentials. | Fix the connection/role/network issue. Do not substitute `DATABASE_URL`; current Prisma config reads `PG*` variables. |
| Prisma reports pending/failed migrations | Run `npx prisma migrate status` from `cloud-be/` and verify database identity before any action. | Back up first, review the exact migration, then use `npm run migrate:deploy` only after approval. Never run `migrate reset` or `db push`. |
| `npm ci` fails on a clean Cloud BE checkout | The Cloud BE package lock is ignored and not tracked. | Stop and obtain an approved dependency lock/release policy. Do not copy an arbitrary developer lockfile. |
| PM2 says script missing | Check PM2 `cwd`, build output, and package scripts. Cloud BE production entry is `dist/cloud-be/src/app.js`; production FE uses the verified port in the production PM2 template. | Build from the correct application directory and use the reviewed production-only PM2 template. Do not use the development ecosystem. |
| FE sends API calls to the wrong host | Check the build-time `NEXT_PUBLIC_API_URL`; the expected staging origin is `https://alvaro-api.planetsinemaid.com`. The FE adds `/api`. | Set the exact staging origin before rebuilding Cloud FE. Do not expose or use the Local BE as the Cloud API. |
| Browser reports CORS failure | Compare browser origin exactly with Cloud BE `CLOUD_FE_ORIGIN`; verify `credentials: include`, HTTPS, and allowed CORS headers/methods. | Set the exact FE origin and restart BE. Do not use `*` with credentials. |
| Login succeeds but later API calls are unauthorized | Check cookie domain/host, Secure flag, HTTPS, browser cookie storage, and whether FE/API are same-site. | Use same-registrable-domain hostnames, `NODE_ENV=production`, and exact CORS origin. The session cookie is host-only and SameSite=Strict. |
| `GET /api/auth/me` returns 401 | This is expected without a valid Cloud administrator cookie. | Use it only as a route-reachability probe. It is not a health endpoint or a database check. |
| Cloudflare shows 502/connection error | Check tunnel status, verified loopback listeners, host routing for `alvaro.planetsinemaid.com` and `alvaro-api.planetsinemaid.com`, DNS, and outbound port 7844. | Compare the existing tunnel config with the approved backup; avoid overwriting it. Validate selected ports and routes before changing them. |
| Cloudflare Tunnel is degraded/down | Inspect `cloudflared` service logs and tunnel info; verify DNS and outbound TCP/UDP connectivity to Cloudflare. | Follow the official connectivity pre-checks. Keep origin ports private. |
| Local sync returns 401/403 | Check Local `CLOUD_API_URL`, TLS URL, provisioning/enrollment status, device credential, and Cloud logs. | If automatic provisioning is enabled, verify the same protected `LOCAL_DEVICE_PROVISIONING_SECRET` is configured in both backends. Otherwise issue a fresh one-time enrollment code from Cloud. Confirm Cloud has the current public key and active device. |
| Configuration release signature fails on Local | Confirm Cloud private signing key and corresponding Local public key belong together; check Local API URL and trusted clock. | Coordinate approved key distribution/rotation; do not place the private key on Local or in Cloud FE. |
| User activation/reset fails | Check token expiry, employee active status, Cloud connectivity, and `ACTIVATION_TOKEN_TTL_MINUTES` range. | Issue a new one-time credential through the admin flow and deliver it securely. No email sender is configured by this repository. |
| Cloud sign-up page cannot create an account | Backend `POST /api/auth/register` intentionally returns HTTP 410. | Use the approved administrator-managed user creation flow after a supported first-admin process exists. |
| Remote product images do not load | `cloud-fe/next.config.js` allows a single hardcoded legacy-branded host under `/images/**`, retained temporarily. | Confirm the approved replacement hostname. Changing the allowlist requires an approved application-source change and rebuild. |

Official tunnel reference: [Cloudflare connectivity pre-checks](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/troubleshoot-tunnels/connectivity-prechecks/).
