# Server Requirements

Version: 1.0
Last updated: 2026-12-04

This repository does not contain a production server definition or a CI matrix
that certifies operating-system or database versions. The following table
separates repository evidence from deployment recommendations.

## Runtime and platform

| Component | Repository evidence | Deployment guidance |
|---|---|---|
| Ubuntu | No supported Ubuntu release is declared or tested in this repository. | Ubuntu Server 24.04 LTS is a candidate for a new server, not a certified support statement. Confirm with the operator and test the complete release before production. |
| Node.js | No `engines`, `.nvmrc`, or `.node-version` pin is present. The development workspace used Node.js `v24.14.0`. | Use Node 24.14.0 for parity until a version is formally pinned. Rebuild native dependencies after changing Node versions. |
| npm | Cloud BE has a `package.json`; the root install script uses `npm install`. The Cloud BE `package-lock.json` is ignored and not tracked. | Do not claim reproducible npm installs from a clean checkout. Treat a reviewed, committed lockfile as a release prerequisite before production. |
| Yarn | Cloud FE has a tracked Yarn v1 lockfile. The FE's PM2 development entry uses `yarn`. No Yarn version is pinned. | Use Yarn Classic (1.x) with `--frozen-lockfile`, and record the selected version in the server change record. |
| PostgreSQL | The application uses PostgreSQL through Prisma's `@prisma/adapter-pg`. The repository does not pin a server version. | Choose and verify a supported PostgreSQL release with the database owner. Keep it private; do not infer support from the local development database. |
| Prisma | Cloud BE depends on Prisma ORM 7 (`prisma` and `@prisma/client` 7.10.1-compatible ranges). | Generate the client and deploy checked-in migrations using the commands in [DATABASE.md](./DATABASE.md). |
| PM2 | Root `ecosystem.config.js` is present, but PM2 is not pinned in the application dependencies. | Install PM2 globally under the dedicated application account and record the exact version. Audit the existing PM2 daemon and process list before use. |
| Cloudflare Tunnel | No `cloudflared` binary/version or tunnel config is checked in. | Install `cloudflared` from the official Cloudflare repository and record its version. Protect tunnel credentials outside Git. |

## System packages

The repository does not specify Ubuntu packages. A new-server baseline may
require:

- `ca-certificates`, `curl`, and `git` for repository/package access.
- PostgreSQL server/client packages only if PostgreSQL is hosted on this same
  server; otherwise use the database provider's approved client tooling.
- `build-essential` and Python only if a dependency must compile a native
  module because a compatible prebuilt binary is unavailable.
- `cloudflared` from Cloudflare's official Debian/Ubuntu repository.

Confirm package versions and installation policy with the server owner.
Cloudflare's current installation procedure is documented in its
[Cloudflare Tunnel guide](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/create-local-tunnel/).

## Provisional resource sizing

No workload benchmark or capacity target is stored in this repository. For a
small Development/staging trial only, **4 vCPU, 8 GiB RAM, and 50 GiB SSD** is a
provisional starting point for Cloud FE, Cloud BE, and a small PostgreSQL
instance on one host. This is not a production guarantee. Measure Next.js build
peak memory, concurrent admin usage, transaction volume, database growth, and
backup retention before sizing production.

## Network and firewall

- Public clients should reach Cloudflare edge HTTPS. Cloudflare Tunnel carries
  requests to loopback services; opening origin ports to the Internet is not
  required.
- Bind Cloud FE and Cloud BE to loopback for the tunnel origin. The Cloud BE
  defaults to `127.0.0.1`; keep `SERVER_HOST=127.0.0.1` explicitly in
  production.
- Do not expose PostgreSQL port `5432`, Cloud FE/BE origin ports `3030` and
  `4040`, or any selected alternate origin ports publicly.
- Preferred Cloud FE/BE ports are `3030` and `4040`, but target-server
  availability is unverified. Inspect sockets and process owners on Ubuntu
  before deployment; if occupied, select other free ports without stopping
  existing services and keep PM2, Tunnel origins, and health checks aligned.
- Restrict SSH to an approved administrator source range.
- Allow the outbound DNS/HTTPS required for package operations and Cloudflare
  Tunnel. Cloudflare documents tunnel connectivity on TCP/UDP port `7844`;
  verify the current requirements for the chosen tunnel mode.
- If PostgreSQL is on another private host, restrict database ingress to the
  Cloud application host/private network only.

No firewall or server rules were inspected or changed for this documentation
task.
