# Operations on Linux

## Development and isolated demo

Use Docker Engine with Compose v2 supporting `--wait`, a free loopback port and access to Maven Central, npm and Docker Hub. The initial build downloads dependencies. From the checkout run

```sh
docker compose --env-file .env.example up -d --build --wait --wait-timeout 200
docker compose --env-file .env.example ps
```

Open http://localhost:3000. Override PORT for local conflicts. Run `docker compose --env-file .env.example down` to stop. The PostgreSQL volume remains. Never attach the demo volume to a live instance. The demo uses fictional records and intentionally broad enrollment and grading dates.

For interactive development use the two local processes in the README. Set PORTAL_API for a different Vite backend. The default development database is file-backed H2 in PostgreSQL compatibility mode. PostgreSQL is the deployment database.

## Private production installation

1. Use a patched Linux host with Docker Engine, Compose v2, restricted operator access, persistent storage, time synchronization, DNS and a TLS reverse proxy. Permit public traffic only through HTTPS and the HTTP challenge or redirect port. Protect SSH separately.
2. Check out a reviewed revision and record its SHA. Create a protected environment file with `install -m 600 .env.production.example .env`. Use a secrets manager or restricted service environment for production secrets. Do not place secret values on the command line, in tickets or in build arguments.
3. Supply a strong random database password and a unique bootstrap password of 12–64 characters within 72 UTF-8 bytes. Keep PORTAL_DEMO=false and COOKIE_SECURE=true. Use a new project name and volume. Confirm `docker compose -p brownford-live --env-file .env config --quiet`.
4. Build and start. Flyway runs before the backend becomes healthy. The first boot creates the institutional reference catalog and one admin when the account table is empty.

```sh
docker compose -p brownford-live --env-file .env build --pull
docker compose -p brownford-live --env-file .env up -d --wait --wait-timeout 200
docker compose -p brownford-live --env-file .env ps
curl --fail --silent http://127.0.0.1:3000/ > /dev/null
```

5. Terminate TLS at the host. A minimal Caddy site block follows. Replace the example host, configure DNS and follow the proxy's certificate instructions. Keep the application under the origin root. Use origin and edge rate limits appropriate to campus traffic. The internal proxy sees the connection from the edge and can share a source limit across clients.

```caddy
portal.example.edu {
    reverse_proxy 127.0.0.1:3000
    header Strict-Transport-Security "max-age=31536000"
}
```

6. Sign in as admin through HTTPS, update the bootstrap account's email, rotate the password and verify that the prior session ends. Remove ADMIN_PASSWORD from the runtime environment and recreate the backend. Set up individually named administrative accounts. Verify no public demonstration logins exist. Import validated records as needed. Define current dates, reconcile catalog differences, confirm policy, review authorization and run an acceptance test before admitting users.

### Environment

| Variable | Scope |
| --- | --- |
| DB_PASSWORD | Required by Compose. Changing this file does not rotate a PostgreSQL role on an existing volume |
| ADMIN_PASSWORD | Empty database bootstrap only, ignored after accounts exist |
| PORTAL_DEMO | Defaults false. Enabling creates public test identities on first boot only |
| COOKIE_SECURE | Compose defaults true. Disable only in isolated development over HTTP |
| PORT | Loopback frontend port, default 3000 |
| PORTAL_ZONE | Default Asia/Manila. Keep application and database local dates aligned |
| DB_URL, DB_USER | Direct backend startup. Compose uses db:5432/brownford and the portal role |
| PRESIDENT_THRESHOLD, DEAN_THRESHOLD, GOOD_THRESHOLD | Reporting thresholds. Keep ascending within 1.00–5.00 |

Only Nginx is bound to a host port. Java and Nginx run as non-root. Compose uses health checks, restart unless stopped and rotating container logs. The web image is a static build. Rebuild to deploy frontend changes. Sessions reside in one backend process, so expect a new sign-in after restart. Scaling to multiple replicas needs a shared session and throttle strategy.

## Backup and recovery

Use an encrypted backup location outside Git, with restricted access. The example assumes the above production project and environment. Preserve configuration and encryption keys separately. Back up before upgrades and on a retention schedule approved by the institution.

```sh
umask 077
backup=/secure-backups/brownford-$(date +%Y%m%d-%H%M%S).dump
docker compose -p brownford-live exec -T db pg_dump -U portal -Fc brownford > "$backup"
test -s "$backup"
docker compose -p brownford-live exec -T db pg_restore --list < "$backup" > /dev/null
```

Restore into a **new** database. Never restore over the live database to test a backup.

```sh
docker compose -p brownford-live exec -T db createdb -U portal restore_check
docker compose -p brownford-live exec -T db pg_restore -U portal --exit-on-error --no-owner -d restore_check < "$backup"
docker compose -p brownford-live exec -T db psql -U portal -d restore_check -c "select grade_state,count(*) from registrations group by grade_state"
```

Compare record counts, grade distributions and schema history. Rehearse sign-in and registration on a private copy. For a recovery use a separate Compose project with a fresh database service, restore into its empty brownford database before starting Java, then validate the recovered instance before changing the reverse proxy.

## Upgrades, rollback and troubleshooting

Take an outage for schema changes and stop writes. Save the old SHA and image IDs. Test the new release on a backup restoration, check Flyway history and compare academic totals. Build the reviewed release, start with `up -d --wait`, check logs, sign in and test authorized reads. To roll back a schema-changing deployment, restore the pre-upgrade backup into an isolated project with the prior images and point traffic back after validating. Reconcile any subsequent writes first. Never edit applied migrations, disable validation or delete volumes to resolve upgrade failures.

- Inspect `docker compose -p brownford-live logs --tail 100 backend frontend db` locally and redact identifiers before sharing.
- For login failures check HTTPS, secure cookies, clock, activation, session expiry and rate limits. A forgotten password uses the verified administrator procedure in the [user guide](guides.md).
- For unhealthy database startup check disk space, the existing role password and volume ownership. For a missing admin check whether an existing volume was reused.
- For a blank schedule check period, program, assigned curriculum, faculty status and published enrollment. Closed academic periods and outstanding grades can block progression.
- Strict enterprise proxies may require their trusted root certificate in build stages. Never add private keys to images or disable certificate verification.
