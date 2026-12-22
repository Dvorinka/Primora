# Grille Production Readiness

Status checklist for self-hosted production use. Everything listed under
"Hardened" is implemented and verified; "Known limits" is the honest
remainder.

## Hardened

- **Graceful shutdown** - the backend drains in-flight requests for up to
  10 s on SIGTERM/SIGINT (`internal/app`) and releases advisory locks.
- **Scoped API keys** - `ingest` / `read` / `write` / `admin`, enforced in
  auth middleware before handlers run. Legacy keys without stored scopes act
  as `admin`.
- **Brute-force protection** - Better Auth rate limiting is enabled
  unconditionally; an IP-level limiter caps `/auth/*` at 60 req/min, and
  per-identity API rate limits apply via `USER_RATE_LIMIT_PER_MINUTE` /
  `API_KEY_RATE_LIMIT_PER_MINUTE` in Dragonfly.
- **SSRF protection** - outbound webhooks and scheduled jobs exclude cloud
  metadata endpoints and non-canonical numeric/hex loopback encodings.
- **Metrics** - `GET /api/v1/metrics` in Prometheus text format.
- **Retention** - per-project sweeper for telemetry events, audit log rows,
  and webhook deliveries (`retention_*_days`, 0 = disabled, default 90).
- **Edge security** - nginx emits `X-Frame-Options`, `X-Content-Type-Options`,
  `Referrer-Policy`, `Permissions-Policy`, and a CSP scoped to the SPA only.
- **Compose hygiene** - all services have healthchecks and
  `restart: unless-stopped`; Dragonfly is pinned to `v2.0.0`; Mailpit lives
  only in `docker-compose.dev.yml`.
- **Secrets** - `setup.sh` generates `JWT_SECRET`, `BETTER_AUTH_SECRET`, and
  `GRILLE_ENCRYPTION_KEY`; vault secrets, logins, integration credentials,
  and webhook secrets are AES-256-GCM encrypted at rest.
- **External object storage** - `BACKEND_STORAGE_DRIVER=s3` supports any
  S3-compatible API (AWS, MinIO, Garage, R2) plus SigV4 presigned GET/PUT URLs.
- **HA scheduler & alerts** - PostgreSQL advisory-lock leadership ensures
  only one backend replica scans due jobs and alert rules; failover verified
  across replicas.
- **Sandboxed functions option** - `FUNCTIONS_DRIVER=docker` runs invocations
  in ephemeral locked-down containers (`--network none`, read-only rootfs,
  128 MiB, 0.5 CPU, non-root, `--cap-drop ALL`).
- **Release images & SBOMs** - GitHub release builds `linux/amd64` +
  `linux/arm64` via buildx/QEMU and attaches CycloneDX SBOMs.
- **CI coverage** - Go tests, frontend tests + typecheck, all three Docker
  builds, golangci-lint, migration up/reset/up round-trip, and a compose E2E
  smoke (`scripts/smoke-e2e.sh`).
- **Backups** - `scripts/backup.sh` / `scripts/restore.sh` cover the database
  (custom-format dump) and the storage volume.

## Known limits

- **Single-host default topology.** Compose runs postgres and dragonfly on
  one host; multi-node clustering is left to operators bringing external HA
  Postgres/S3/Dragonfly.
- **No TLS inside the stack.** Terminate at a front proxy (Caddy/Traefik);
  see `DEPLOYMENT_GUIDE.md`.
- **Function isolation ceiling.** `exec` runs with backend privileges;
  `docker` requires the Docker socket (root-equivalent on the host). Hostile
  multi-tenant code needs microVM isolation (Firecracker/gVisor), which is
  on the post-1.0 roadmap.
- **Metrics are in-memory counters.** `/api/v1/metrics` covers request
  totals/errors/duration, not per-route histograms or DB pool stats yet.
- **`/api/v1/metrics` is unauthenticated.** Scrape-only design; block it at
  the edge for public instances (commented rule in `infra/nginx/default.conf`).

## systemd timer for backups

`/etc/systemd/system/grille-backup.service`:

```ini
[Unit]
Description=Grille backup

[Service]
Type=oneshot
WorkingDirectory=/opt/grille
ExecStart=/opt/grille/scripts/backup.sh
```

`/etc/systemd/system/grille-backup.timer`:

```ini
[Unit]
Description=Nightly Grille backup

[Timer]
OnCalendar=*-*-* 03:17:00
Persistent=true

[Install]
WantedBy=timers.target
```

## Verification

```bash
./scripts/verify-production-ready.sh   # structural check
./scripts/smoke-e2e.sh                 # live E2E against a running stack
npm run check                          # typecheck + tests + builds + generated drift
```
