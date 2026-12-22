# Grille Roadmap

Grille is a self-hosted backend platform where people and agents see only the windows you cut for them. One Compose stack delivers auth, Postgres-backed APIs, database tooling, object storage, document collections, functions, schedules, realtime events, telemetry, a secrets vault, scoped API keys, and a signed audit log behind one dashboard.

Architecture specs: [project_backend.md](project_backend.md) | [project_frontend.md](project_frontend.md)

---

## Shipped (v0.1 - v1.0)

### Phase 0 - Foundation
- Go + Gin API with sqlc, goose migrations, structured JSON logging, and OpenAPI contract
- Better Auth + Hono auth service (email/password + GitHub, Google, Discord, Microsoft OAuth, JWKS verification)
- SolidJS + Vite frontend, Docker Compose stack, nginx proxy, MIT license, CI

### Phase 1 - Ecosystem & Release Plumbing
- `grille` CLI (`apps/cli`) wrapping `@grille/api-client` with standalone binaries
- `@grille/mcp` stdio server (`apps/mcp`) exposing `grille_*` tools
- Instance admin users view backed by Better Auth admin plugin
- Multi-arch release pipeline (`linux/amd64`, `linux/arm64`), GitHub Releases, GHCR images, CycloneDX SBOMs

### Phase 2 - Databases (DBX)
- Persistent `@dbx-app/mcp-server` stdio subprocess (90+ drivers)
- Saved connection registry with encrypted credentials, auto-registered platform Postgres and Dragonfly
- Schema browser, table column inspector, SQL query grid, Redis console, SVG foreign-key schema graph
- Server-side DB-to-DB row transfer (`POST .../db-connections/:id/transfer`, bounded at 1,000 rows)

### Phase 3 - Observability & Telemetry
- `POST /api/v1/ingest` authenticated by `X-Grille-Key` / `X-API-Key` (batches up to 500 events)
- Error grouping by fingerprint, component auto-registration, latency series (`avg`/`p50`/`p95`/`max`), SSE stream
- `@grille/client` SDK with queued batching, `keepalive` flush, and `installAuto()`

### Phase 4 - Integrations & Webhooks
- Encrypted connector registry (`core.integrations`) with Rybbit web analytics panel
- Outbound webhooks (`core.webhooks`, `core.webhook_deliveries`) signed with HMAC-SHA256 (`X-Grille-Signature`), wildcard event filters, retry backoff, SSRF protection
- Transition-based alert rules (`heartbeat_silence`, `error_spike`) and public inbound hooks (`event`, `job`, `function` modes)

### Phase 5 - Distribution
- Tauri 2 desktop shell (`apps/desktop`) with tray presence and signed auto-updater (`tauri-plugin-updater` + minisign)
- Installable PWA with Workbox app-shell caching (`NetworkOnly` for `/api`, `/auth`, `/mailpit`)

### Phase 6 - Production Hardening
- Graceful shutdown, security headers + SPA-scoped CSP, unconditionally enabled auth rate limiting
- Scoped API keys (`ingest`, `read`, `write`, `admin`) enforced in middleware
- Per-project retention sweeper (`events`, `audit`, `webhook` deliveries)
- Prometheus exposition at `GET /api/v1/metrics`
- Backup/restore scripts (`scripts/backup.sh`, `scripts/restore.sh`), migration up/reset/up CI job, Compose E2E smoke test, k6 load sanity script
- Mailpit isolated in `docker-compose.dev.yml`

### Phase 7 & 8 - Automation, Realtime & Presence
- Cron-scheduled jobs with plain-language picker, edit flow, run history, and `secret://NAME` payload resolution
- PostgreSQL advisory-lock leadership for multi-replica scheduler and alert evaluator failover
- Realtime SSE event stream, online presence tracking (`presence.update`, `GET .../realtime/presence`), and `custom.*` client event publishing

### Phase 9 - Functions
- Project-scoped JS/TS executed by Bun or Deno (`core.functions`, `core.function_runs`)
- Dual drivers: host `exec` (default) and ephemeral locked-down `docker` sandbox (`--network none`, read-only rootfs, 128 MiB, 0.5 CPU, non-root, `--cap-drop ALL`)
- Four trigger sources: manual invoke, scheduled jobs, inbound hooks, and `event_pattern` subscriptions

### Phase 10 - S3-Compatible Storage
- `BACKEND_STORAGE_DRIVER=s3` via stdlib-only SigV4 (AWS, MinIO, Garage, R2)
- Presigned GET/PUT URLs (`POST /buckets/:id/object-presigns`) with `S3_PUBLIC_ENDPOINT` host rewriting

### Phase 11 - Document Queries, Email Surface & Secrets Vault
- PostgREST-style `filter` and `order` queries on JSONB collection documents
- Templated outbound mail with `core.email_log` delivery history
- AES-256-GCM project secrets vault + Argon2id/XChaCha20-Poly1305 local vault (`vault:*`, `secrets:*`, `inject`, `agent` broker)
- Stable-id app logins across vault, CLI, desktop, dashboard, and MCP (`grille_logins_*`)
- Actor-attributed audit logging (`actor_type`, `actor_name`)

### Phase 12 - Grille Identity & Full Console Overhaul
- Renamed platform from Primora to Grille with backwards-compatibility shims (`X-Primora-*`, `PRIMORA_*`, `~/.config/primora`)
- Complete Cardan grille visual identity (bottle-green ground, chamfered plates, lamp-brass active highlights, light sage theme, Martian Mono + Schibsted Grotesk, working 8x8 Fleissner turning grille)
- Replaced legacy 2,000-line `App.tsx` monolith with 15 cohesive feature modules under `apps/frontend/src/features/`
- Introduced `The Line` (`Ctrl+K`) deterministic command surface and `g+<key>` keyboard navigation
- Surfaced previously backend-only capabilities in the UI: DB-to-DB transfer, S3 presigned URLs, realtime presence and custom event publishing, and audit actor filtering
- Full `@grille/api-client` contract parity in client-side demo mode (`?demo=true`)
- Regenerated all SVG/PNG/ICO/ICNS brand assets, restyled Tauri desktop UI, and rebuilt `landing/index.html`

---

## Post-1.0 Roadmap

Ordered by operational leverage. Each item ships as an independent vertical slice when scheduled.

1. **MicroVM function isolation** - Firecracker or gVisor driver option for hostile multi-tenant workloads without mounting the Docker socket.
2. **Enterprise SSO (OIDC / SAML)** - Configurable external identity providers alongside email/password and social OAuth, plus SCIM group-to-org role mapping.
3. **Multi-node HA deployment guide** - Reference compose/Kubernetes manifests with external managed Postgres, Dragonfly cluster, S3 storage, and multiple stateless API replicas.
4. **First-party multi-language SDKs** - Lightweight ingest and realtime clients for Go, Python, and Rust generated from the OpenAPI contract.
5. **Connector plugin interface** - Generalize the Rybbit connector pattern so additional analytics, alerting, and log sinks plug into `core.integrations` without bespoke handler boilerplate.
6. **Versioned docs site** - Dedicated static documentation site published from OpenAPI + markdown once the post-1.0 API surface stabilizes.
7. **Desktop OS code signing** - macOS notarization and Windows Authenticode signing in the release workflow once certificates are provisioned.
8. **Per-route Prometheus histograms** - Expand `/api/v1/metrics` with route-level latency histograms and pgx pool utilization stats.

---

## Out of Scope

- Managed or hosted SaaS tier - Grille stays strictly self-hosted.
- Per-request compute billing or hosted function execution.
- Embedding DBX's desktop GUI - Grille consumes DBX solely as a headless MCP subprocess.
