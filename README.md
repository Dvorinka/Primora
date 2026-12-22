<p align="center">
  <img src="./grille.svg" alt="Grille" width="120">
</p>

<h1 align="center">Grille</h1>

<p align="center">
  Your own backend, where people and agents see only the windows you cut for them.<br>
  Auth, databases, storage, functions, schedules, telemetry, secrets vault, and signed audit logs on your own hardware.
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> |
  <a href="QUICK_START.md">Quick Start Guide</a> |
  <a href="ROADMAP.md">Roadmap</a> |
  <a href="DEPLOYMENT_GUIDE.md">Deployment</a> |
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <a href="https://github.com/Dvorinka/Primora/actions/workflows/ci.yml"><img src="https://github.com/Dvorinka/Primora/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/Dvorinka/Primora/releases"><img src="https://img.shields.io/github/v/release/Dvorinka/Primora" alt="Release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Dvorinka/Primora" alt="License"></a>
</p>

## What is Grille?

A turning grille is a card with holes laid over ciphertext: only the letters you cut show through. Grille runs your self-hosted backend the same way. Every human member and every API key (`prm_*`) operates through scoped windows (`ingest`, `read`, `write`, `admin`), and every mutation and secret reveal is signed and recorded in the audit log.

There is no managed or hosted tier. Everything runs in one Docker Compose stack on your own hardware.

## Screenshots

| Sign in | Overview | Agents |
|:-:|:-:|:-:|
| ![Turning grille sign-in](docs/screenshots/signin.png) | ![Project overview and 24-hour traffic](docs/screenshots/overview.png) | ![Agents and scoped API keys](docs/screenshots/agents.png) |

<details>
<summary>More screenshots</summary>

| Vault | Databases | Storage |
|:-:|:-:|:-:|
| ![Secrets and app logins vault](docs/screenshots/vault.png) | ![Database browser, SQL query, schema graph, and transfer](docs/screenshots/databases.png) | ![Object storage buckets and previews](docs/screenshots/storage.png) |

| Collections | Telemetry | Schedules | Audit |
|:-:|:-:|:-:|:-:|
| ![JSON collections with filter and order queries](docs/screenshots/collections.png) | ![Telemetry health, issues, and metrics](docs/screenshots/telemetry.png) | ![Schedules and live events](docs/screenshots/automation.png) | ![Actor-attributed audit log](docs/screenshots/audit.png) |

</details>

## Features

- **The Line (`Ctrl+K`) and keyboard chords** - deterministic command line at the bottom of every page that shows what it will do before running, refuses destructive delete commands, defaults keys to `read`, and refuses plaintext values in `seal`. Navigate anywhere with `g` then a page letter (e.g. `g d` for Databases, `g v` for Vault).
- **Agents and scoped keys** - mint `prm_<prefix>_<secret>` credentials across `ingest`, `read`, `write`, and `admin` windows, inspect agent-authored audit changes, and generate ready-to-paste setup prompts for coding agents.
- **Secrets vault and app logins** - AES-256-GCM project secrets and stable-id app logins, plus an Argon2id/XChaCha20-Poly1305 local vault shared by the CLI and desktop app. Opening a value is audit-logged and auto-seals after 12 seconds.
- **Organizations, projects, and auth** - workspaces with org/project roles, Better Auth email/password plus optional GitHub, Google, Discord, and Microsoft OAuth (JWT verified against JWKS), instance admin account controls, and in-app instance overrides (signup, mail, rate limits).
- **Databases (DBX) and transfer** - saved connections backed by `@dbx-app/mcp-server` (Postgres, MySQL, SQLite, Redis, MongoDB, and 90+ drivers) with schema browser, SQL query grid, FK graph, Redis console, and server-side DB-to-DB row transfer.
- **Object storage** - public and private buckets on local disk or any S3-compatible store (AWS, MinIO, Garage, R2) with inline image/text previews, rename/move/copy, and short-lived SigV4 presigned GET/PUT URLs.
- **Collections** - schema-flexible JSON documents in Postgres JSONB with PostgREST-style filter and order queries (`status.eq.published`, `views.desc`).
- **Functions** - project-scoped JS/TS executed by Bun or Deno on the host (`exec`) or in ephemeral locked-down containers (`docker` driver). Trigger manually, from cron schedules, inbound hooks, or matching domain events (`document.*`, `custom.*`, `*`).
- **Schedules, realtime, and presence** - plain-language cron picker with `secret://NAME` payload resolution, HA PostgreSQL advisory-lock leadership, SSE event stream with online presence counts, and `custom.*` client event publishing.
- **Connections, webhooks, alerts, and inbound hooks** - Rybbit analytics connectors, HMAC-SHA256 outbound webhooks (`X-Grille-Signature`) with wildcard subscriptions, transition-based telemetry alert rules (`heartbeat_silence`, `error_spike`), deploy markers, and public inbound ingest hooks (`event`, `job`, `function` modes).
- **Telemetry** - error grouping by fingerprint, logs, heartbeats, metric series (`avg`/`p50`/`p95`/`max`), and live SSE streaming via `POST /api/v1/ingest` and `@grille/client`.
- **Audit log and email log** - every mutating request and reveal attributed to a person, API key, or system actor, filterable and exportable as CSV or JSON, alongside transactional email delivery logs.
- **Demo mode** - full client-side seeded workspace via `?demo=true` covering every page and interaction without a backend.

## Architecture

```
Browser / CLI / MCP --> Nginx --+--> Frontend      SolidJS + Vite + Tailwind v4
                                +--> Auth          Better Auth + Hono (JWKS)
                                +--> API           Go + Gin + sqlc + goose
                                        |
                                        +--> PostgreSQL   primary datastore + advisory locks
                                        +--> DragonflyDB  cache + rate limits
                                        +--> Storage      local disk or S3-compatible
                                        +--> DBX          persistent stdio subprocess
                                        +--> Functions    bun / deno (exec or docker)
```

## Quick Start

Prerequisites: Docker with the Compose plugin.

```bash
curl -fsSL https://raw.githubusercontent.com/Dvorinka/Primora/master/install.sh | bash
```

Installs the stack, prompts for your public URL, generates secrets (`JWT_SECRET`, `BETTER_AUTH_SECRET`, `GRILLE_ENCRYPTION_KEY`), and starts Compose. Non-interactive: `PUBLIC_URL=https://grille.example.com bash install.sh`.

From a clone:

```bash
git clone https://github.com/Dvorinka/Primora.git && cd Primora
./scripts/setup.sh
```

Open `http://localhost`, or append `?demo=true` to explore with seeded demo data. Existing installs from the pre-rename release keep working: legacy `X-Primora-Key`, `X-Primora-Signature`, `PRIMORA_*` environment variables, and `~/.config/primora` config paths remain accepted as compatibility shims.

## Ecosystem

- **[CLI](apps/cli)** - `grille` for orgs, projects, buckets, objects, documents, keys, schedules, events, local and remote vaults, app logins, the `grille agent` credential broker, and `stack:*` compose operations.
- **[MCP server](apps/mcp)** - `@grille/mcp` stdio server exposing `grille_*` tools to MCP clients with strict allow-lists.
- **[Desktop](apps/desktop)** - Tauri 2 shell connecting to your deployment URL with system tray presence, signed auto-updates, and a local Secrets Vault window sharing the CLI vault file.
- **Client SDK (`packages/client`)** - `@grille/client` for batched telemetry ingest, SSE channel subscriptions, presence counts, and custom event publishing.
- **PWA** - installable dashboard with offline-aware app shell caching (`/api`, `/auth`, and `/mailpit` stay network-only).

## Documentation

- [QUICK_START.md](QUICK_START.md) - setup, configuration, `The Line`, troubleshooting
- [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) - TLS, SMTP, backups, upgrades, storage, functions trust model
- [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md) - hardened checklist and honest known limits
- [ROADMAP.md](ROADMAP.md) - shipped history and post-1.0 roadmap
- [project_backend.md](project_backend.md) / [project_frontend.md](project_frontend.md) - current architecture specs
- `apps/backend/openapi/openapi.yaml` - canonical API contract

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development workflow and quality checks.

## Security

See [SECURITY.md](SECURITY.md) for reporting vulnerabilities.

## License

[MIT](LICENSE)
