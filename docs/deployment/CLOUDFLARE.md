# Cloudflare DNS and Tunnel

Version: 1.0
Last updated: 2026-12-04

No Cloudflare account, zone, tunnel, domain, `cloudflared` service, or
configuration file was inspected or changed for this task. The values below
are placeholders and an intended routing pattern, not an existing deployment.

## Hostname design

Use two hostnames under the same registered domain so the browser's
SameSite=Strict session cookie works across the FE/API origins:

| Public hostname (example only) | Tunnel origin |
|---|---|
| `admin.<domain>` | `http://127.0.0.1:3030` — Cloud FE |
| `api.<domain>` | `http://127.0.0.1:4040` — Cloud BE |

Set:

- Cloud FE `NEXT_PUBLIC_API_URL=https://api.<domain>/api` **before** its build.
- Cloud BE `CLOUD_FE_ORIGIN=https://admin.<domain>`.
- Local BE `CLOUD_API_URL=https://api.<domain>` (Local app configuration,
  without `/api`).

Replace placeholders only after the domain owner confirms the actual DNS zone
and names. The existing FE image allowlist contains a hardcoded legacy-branded
host that is temporarily retained; see [ENVIRONMENT.md](./ENVIRONMENT.md) and
replace it only after an approved hostname is available.

## Request and TLS flow

```text
Browser -- HTTPS --> Cloudflare edge/DNS
                         |
                    Cloudflare Tunnel
                         |
           cloudflared on the Cloud server
                    /             \
       HTTP loopback                 HTTP loopback
       127.0.0.1:3030                127.0.0.1:4040
          Cloud FE                      Cloud BE
```

Cloudflare terminates public HTTPS. The tunnel connects outbound from the
server; its origin services may use HTTP over loopback. Keep the application
ports and PostgreSQL private. Do not add public inbound rules for `3030`,
`4040`, or `5432`.

The BE's CORS allowlist is one exact `CLOUD_FE_ORIGIN` and allows credentials.
The FE API clients use credentialed requests. Keep both hostnames under the
same registrable domain; an unrelated FE/API domain may cause the
SameSite=Strict cookie to be omitted by browsers.

## Locally managed tunnel example

First inspect the existing Cloudflare account/zone and server state. The
following commands are a reference for a **new, explicitly approved** Ubuntu
host; do not overwrite existing package sources, credentials, or tunnel files.

Install `cloudflared` from Cloudflare's official Debian/Ubuntu repository
(confirm the current instructions first):

```bash
sudo mkdir -p --mode=0755 /usr/share/keyrings
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg \
  | sudo tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
echo "deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main" \
  | sudo tee /etc/apt/sources.list.d/cloudflared.list
sudo apt-get update
sudo apt-get install cloudflared
cloudflared --version
```

Authenticate from an authorized workstation, then create the tunnel and
hostname DNS routes:

```bash
cloudflared tunnel login
cloudflared tunnel create <tunnel-name>
cloudflared tunnel route dns <tunnel-name-or-uuid> admin.<domain>
cloudflared tunnel route dns <tunnel-name-or-uuid> api.<domain>
cloudflared tunnel info <tunnel-name-or-uuid>
```

`cloudflared tunnel login` creates an account certificate. Tunnel credentials
are sensitive; do not paste them into chat, commit them, or copy an account
certificate to an untrusted host. Transfer only the required tunnel credential
using the approved secret-transfer process and restrictive file permissions.

Example `config.yml` structure; UUID, credential path, and hostnames are
placeholders:

```yaml
tunnel: <tunnel-uuid>
credentials-file: /etc/cloudflared/<tunnel-uuid>.json

ingress:
  - hostname: admin.<domain>
    service: http://127.0.0.1:3030
  - hostname: api.<domain>
    service: http://127.0.0.1:4040
  - service: http_status:404
```

Ingress routes forward the request path unchanged. The API origin therefore
receives `/api/...` intact. Validate the rules with the current `cloudflared`
CLI before starting the service. Run `cloudflared tunnel run
<tunnel-name-or-uuid>` during initial verification, then install it as a
systemd service using Cloudflare's current Linux service instructions.
Preserve and back up any existing config before service installation.

## DNS, firewall, and Access

- A published application route creates/uses a DNS CNAME to the tunnel. Verify
  the record in the correct Cloudflare zone before opening the hostname.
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

- [Create a locally managed tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/create-local-tunnel/)
- [Tunnel configuration file](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/configuration-file/)
- [Run `cloudflared` as a service](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/as-a-service/)
- [Tunnel connectivity pre-checks](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/troubleshoot-tunnels/connectivity-prechecks/)
