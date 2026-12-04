# Cloudflare DNS and Tunnel

Version: 1.0
Last updated: 2026-12-04

No Cloudflare account, zone, tunnel, `cloudflared` service, or configuration
was accessed or changed. The user-specified hostnames below are for staging,
not production. The existence and state of the current tunnel still need
verification on the authorized Cloudflare account/server.

## Staging published application routes

Use these exact hostnames. Reuse an existing Cloudflare Tunnel if available;
inspect its current routes before changing anything. Do not create another
tunnel unless no suitable existing tunnel is found and a new one is explicitly
approved.

| Public hostname | Preferred tunnel origin |
|---|---|
| `alvaro.planetsinemaid.com` | `http://127.0.0.1:3030` — Cloud FE |
| `alvaro-api.planetsinemaid.com` | `http://127.0.0.1:4040` — Cloud BE |

Ports `3030` and `4040` are preferred, not yet verified free on the target
Ubuntu server. Check listening ports and existing services before deployment.
If either port is occupied, leave its current process untouched, choose another
available port, and update the PM2 config and matching Tunnel origin. The public
hostnames do not change.

- Staging Cloud FE `NEXT_PUBLIC_API_URL=https://alvaro-api.planetsinemaid.com` before
  its build. Cloud FE adds `/api` to the API origin.
- Staging Cloud BE `CLOUD_FE_ORIGIN=https://alvaro.planetsinemaid.com`.
- Staging Local BE `CLOUD_API_URL=https://alvaro-api.planetsinemaid.com` (without
  `/api`).
Do not use these staging routes or staging data for production.

The existing FE image allowlist contains a hardcoded legacy-branded host that
is temporarily retained; see [ENVIRONMENT.md](./ENVIRONMENT.md).

## Request and TLS flow

```text
Browser -- HTTPS --> Cloudflare edge/DNS
                         |
                    Cloudflare Tunnel
                         |
           cloudflared on the Cloud server
                    /             \
       HTTP loopback                 HTTP loopback
       127.0.0.1:<FE port>           127.0.0.1:<BE port>
          Cloud FE                      Cloud BE
```

Cloudflare terminates public HTTPS. The tunnel connects outbound from the
server; its origin services may use HTTP over loopback. Keep the application
ports and PostgreSQL private. Do not add public inbound rules for `3030`,
`4040`, `5432`, or any selected alternate origin ports.

The BE's CORS allowlist is one exact `CLOUD_FE_ORIGIN` and allows credentials.
The FE API clients use credentialed requests. Keep both hostnames under the
same registrable domain; an unrelated FE/API domain may cause the
SameSite=Strict cookie to be omitted by browsers.

## Tunnel configuration reference

If the existing tunnel is locally managed, its ingress should include these
routes after the verified ports are substituted:

```yaml
tunnel: <tunnel-uuid>
credentials-file: /etc/cloudflared/<tunnel-uuid>.json

ingress:
  - hostname: alvaro.planetsinemaid.com
    service: http://127.0.0.1:<verified-cloud-fe-port>
  - hostname: alvaro-api.planetsinemaid.com
    service: http://127.0.0.1:<verified-cloud-be-port>
  - service: http_status:404
```

For dashboard-managed tunnels, add the same two Published Application routes
to the existing tunnel. Ingress routes must preserve the request path so the
API receives `/api/...` intact. Validate changes using the current Cloudflare
dashboard/CLI and preserve a backup of existing configuration. Do not run
tunnel creation, route, or service-install commands as part of this repository
configuration task. Configure production hostnames on a separately approved
production tunnel/environment.

Tunnel credentials are sensitive; do not paste them into chat, commit them, or
copy an account certificate to an untrusted host. Keep PostgreSQL private and
do not expose origin ports `3030`, `4040`, `5432`, or selected alternate
application ports to the Internet.

## DNS, firewall, and Access

- Verify both hostnames and their DNS records in the authorized
  `planetsinemaid.com` zone before opening them.
- Tunnel traffic is initiated outbound. Cloudflare currently documents
  outbound TCP/UDP port `7844`; verify current regional/transport requirements
  and firewall policy.
- No inbound origin HTTP/HTTPS ports are required for the tunnel.
- Cloudflare Tunnel does not itself mean the application is private. Public
  routes are reachable unless an additional Access policy or application auth
  protects them.
- If using Cloudflare Access on the API hostname, ensure Local device
  synchronization can still authenticate. The current Local code uses
  application Bearer/device credentials; no Cloudflare Access service-token
  configuration is present.
- No Cloud Socket.IO server is configured; do not add WebSocket routing unless
  a separately verified Cloud feature requires it.

## Official references

- [Tunnel configuration file](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/configuration-file/)
- [Tunnel connectivity pre-checks](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/troubleshoot-tunnels/connectivity-prechecks/)
