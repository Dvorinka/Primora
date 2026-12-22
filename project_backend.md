# Grille - Backend Architecture

Authoritative architecture spec for `apps/backend` and `apps/auth`. Grille is a self-hosted backend operating system built for explicit boundaries, predictable performance, and zero vendor lock-in.

## Stack

- **API server**: Go 1.26 + Gin (`apps/backend`), structured JSON logging, CGO-free build
- **Database**: PostgreSQL 17 with `goose` versioned migrations (`apps/backend/db/migrations`) and `sqlc` v1.29.0 type-safe queries (`apps/backend/internal/database/db`)
- **Cache / rate limits**: DragonflyDB (Redis-compatible)
- **Auth service**: Better Auth + Hono (`apps/auth`), cookie sessions, optional OAuth, JWTs verified by Go against JWKS
- **Database tooling**: persistent `@dbx-app/mcp-server` stdio subprocess exposed over REST (90+ drivers)
- **Object storage**: local filesystem default (`BACKEND_STORAGE_DRIVER=local`) or stdlib SigV4 S3-compatible driver (`BACKEND_STORAGE_DRIVER=s3`) with presigned GET/PUT URLs
- **Functions runtime**: JS/TS executed via `bun` or `deno` using host `exec` (default) or ephemeral locked-down `docker` containers (`FUNCTIONS_DRIVER=docker`)
- **Contract**: OpenAPI (`apps/backend/openapi/openapi.yaml`) generates `@grille/api-client` (`packages/api-client/src/generated`)

## Core Modules

| Module | Location | Responsibility |
|---|---|---|
| Config & env | `internal/config` | Typed runtime config, legacy `PRIMORA_*` fallback shims |
| Middleware | `internal/middleware` | Request ID, CORS, compression (`*/stream` bypass), rate limiting, JWT/API-key auth, scope enforcement |
| Handlers | `internal/handlers` | HTTP routing, validation, error mapping (`pgx.ErrNoRows` -> 404, `PgError` codes -> 400/409, `InputError` -> 400) |
| Services | `internal/services` | Platform, DBX, telemetry, webhooks, inbound hooks, alerts, scheduler, functions, secrets, logins, email, retention |
| Storage | `internal/storage` | Local disk store and stdlib SigV4 S3 store with presign support |
| Secrets | `internal/secrets` | AES-256-GCM encryption at rest via `GRILLE_ENCRYPTION_KEY` |
| Observability | `internal/observability` | In-memory Prometheus metrics exporter (`/api/v1/metrics`) |

## Security and Isolation

- **Scoped API keys**: `prm_<prefix>_<secret>` stored hashed with scopes `ingest`, `read`, `write`, `admin`. Legacy unscoped keys act as `admin`.
- **Backwards compatibility**: inbound auth and webhook headers accept both `X-Grille-Key` / `X-Grille-Signature` and legacy `X-Primora-Key` / `X-Primora-Signature`.
- **SSRF protection**: outbound webhooks and scheduled jobs block cloud metadata addresses (`169.254.169.254`, `fd00:ec2::254`) and non-canonical decimal/hex loopback encodings.
- **Audit trail**: mutating requests and secret/login reveals write actor-attributed rows (`actor_type`: `user` | `api_key` | `system`, `actor_name`, `metadata`, `request_id`).
- **Vault boundaries**: project secrets and logins never return plaintext from list endpoints; reveal endpoints require `write` or higher and always emit an audit entry.

## Concurrency and HA

- **Advisory lock leadership**: `JobScheduler` and `alertEvaluator` each hold a session-scoped PostgreSQL advisory lock on a dedicated pinned connection so only one replica scans due work. Manual and inbound-hook triggers work on any replica.
- **Event fan-out**: `publishEvent` dispatches domain events (`document.*`, `object.*`, `job.run`, `issue.created`, `alert.*`, `deploy.marker`, `inbound.received`, `custom.*`) to SSE subscribers, wildcard webhooks, and matching `event_pattern` functions. Presence updates (`presence.update`) remain stream-only.
- **Graceful shutdown**: `http.Server` drains in-flight requests for up to 10 seconds on SIGTERM/SIGINT and releases advisory locks cleanly.

## Quality Gates

- `cd apps/backend && go test ./...`
- `npm run check:generated` (verifies zero drift for sqlc v1.29.0 and OpenAPI client)
- `goose` up / reset / up migration round-trip in CI
- `scripts/smoke-e2e.sh` against the live Compose stack
