# PostgreSQL and DBeaver access

The production PostgreSQL container listens on port `5432` inside Docker and is published only as
`127.0.0.1:55437` on the server. It must never be published on `0.0.0.0`, `::`, or the server's
public address. The application is similarly published on `127.0.0.1:7505`; the existing HTTPS
reverse proxy is the only public web entry point.

When an authenticated tunnel on the same host is centrally configured to reach a private host IP
instead of loopback, set `APP_HOST_BIND_IP` to that exact private address. Keep the default
`127.0.0.1` everywhere else, and never change the PostgreSQL loopback binding.

## Role boundaries

- `portfolio_app` is the application and migration owner. It has login, database connect, and
  `public` schema usage/create rights, but it is `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, and
  `NOREPLICATION`. Do not use it for server administration.
- `portfolio_admin` is the container bootstrap administrator. Use it only for controlled DBeaver
  maintenance, backup/restore, role recovery, and approved migrations. The application must never
  receive these credentials.
- Supply both credentials out of band. No password or connection secret belongs in this repository,
  a screenshot, a reconciliation report, or shell history.

## DBeaver with the built-in SSH tunnel

Create a PostgreSQL connection and enter these values on the **Main** tab:

| Field | Value |
| --- | --- |
| Host | `127.0.0.1` |
| Port | `55437` |
| Database | `portfolio` |
| Authentication | Database Native |
| Username | `portfolio_admin` for maintenance, or `portfolio_app` for application-scope inspection |
| Password field | Paste the matching value from the approved secret channel; do not save it globally |

On the **SSH** tab, enable **Use SSH Tunnel**:

| Field | Value |
| --- | --- |
| Host/IP | The production server's SSH hostname or public IP |
| Port | The server's configured SSH port, normally `22` |
| User name | The server SSH account |
| Authentication | Prefer the existing SSH private key or agent |
| Remote host/port | DBeaver derives `127.0.0.1:55437` from the Main tab |

Select **Test Connection**. A successful tunnel must not be treated as evidence that the port is
publicly reachable; it proves the opposite path through authenticated SSH.

## Required verification

On the server, set `PUBLIC_SERVER_IP` to its non-loopback address and run:

```sh
PUBLIC_SERVER_IP=<server-public-ip> scripts/network-smoke.sh
```

The script must report local success for `127.0.0.1:55437` and `127.0.0.1:7505`, and public refusal
for `<server-public-ip>:55437`. Also verify the portfolio site through its HTTPS URL. Stop the
cutover if the database accepts a direct public connection or the application bypasses HTTPS.
