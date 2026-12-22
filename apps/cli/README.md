# @grille/cli

`grille` - command-line client for a Grille deployment, plus a local
encrypted secrets vault and compose-stack operator commands.

## Build

```bash
npm run build --workspace @grille/cli   # → dist/cli.js
node dist/cli.js login                   # or: npx grille login once published
```

## Auth

- `grille login` - session sign-in against your deployment.
- `grille login --api-key prm_…` - or export `GRILLE_API_KEY`.

Context lives in `~/.config/grille/config.json`; `grille use` picks org +
project interactively.

## Commands

`orgs`, `projects`, `buckets`, `objects` (list/upload/download/rm), `keys`,
`jobs`, `events:send`, `audit:list --follow`. Every command accepts `--json`.

```sh
grille events:send custom.deploy.done --data '{"sha":"abc123"}'
```

`events:send` publishes a `custom.*` event — realtime subscribers, matching
webhooks, and `event_pattern` functions all fire.

```sh
grille documents:list --collection users \
  --filter "status.eq.active,age.gt.18" --order "age.desc"
```

`--filter` takes comma-separated `field.op.value` terms — ops `eq neq gt gte lt
lte like in is`; dotted paths index into document data (`meta.city.eq.Prague`),
`id`/`created_at`/`updated_at` are also filterable. `--order` is a
`field.asc|field.desc` list.

## Vault

A local encrypted vault for secrets the CLI holds - API keys, deployment `.env`
values, anything you would otherwise leave in a dotfile or shell history.

```bash
grille vault init                    # create ~/.config/grille/vault.bin
grille secrets set STRIPE_KEY        # value prompted, or --value / stdin
grille secrets set OPENAI --value sk-… --url https://platform.openai.com --notes "prod"
grille secrets import .env           # import KEY=value pairs
grille secrets list                  # names + urls + timestamps, never values
grille secrets get STRIPE_KEY        # prints the value (scriptable)
grille secrets rm STRIPE_KEY --yes
grille logins set my-app --username ada --origin http://localhost:3000
grille logins get my-app --json
grille logins list
```

`logins` is a username and password for a stable app id (`my-app`, a project
slug). The id is not a host or a port. `origin` is only the current URL.

Format: Argon2id (64 MiB / 3 / 4) → XChaCha20-Poly1305 over a single JSON
payload; the parameter header is the AEAD's AAD, atomic tmp+rename writes.
Clean-room implementation - compatible with nothing but itself.

Password source order: live session → `GRILLE_VAULT_PASSWORD` →
`--password-file` → hidden prompt. `GRILLE_VAULT` overrides the file
location.

## Project vault (server)

`--remote` targets the project's server-side vault instead of the local file —
AES-256-GCM at rest in Postgres, shared with the team and the web dashboard's
Vault page. No vault password; it uses your `grille login` session or
`GRILLE_API_KEY`.

```bash
grille secrets set STRIPE_KEY --value sk-… --remote
grille secrets list --remote          # metadata only — names, urls, notes
grille secrets get STRIPE_KEY --remote  # explicit reveal, audit-logged
grille secrets rm STRIPE_KEY --remote --yes
grille secrets import .env --remote --overwrite
grille logins set my-app --username ada --remote
grille logins get my-app --remote
```

Job payloads reference secrets as `secret://NAME`; the scheduler resolves them
at delivery, so payloads on disk never contain plaintext:

```json
{"auth": "secret://STRIPE_KEY"}
```

## Sessions

`grille vault unlock --ttl 900` proves the password once, then writes a
TTL'd session key (`vault.session`, 0600) so agents and scripts use the
vault without ever seeing the password. `grille vault lock` revokes
immediately; expiry does it on its own. The session file is same-user
readable for its lifetime — that is the trade, bounded by the TTL.

## Agent broker

`grille agent` wraps one process: the child gets dummy tokens and a
loopback base URL; the broker attaches the real secret on the wire.

```bash
grille agent --anthropic CLAUDE_KEY --openai OAI_KEY --ttl 900 -- claude
grille agent --upstream stripe=https://api.stripe.com -- npm test
```

Presets: `anthropic`, `openai`, `openrouter`, `groq`, `deepseek`, `xai`,
`github`, `npm`. Each flag takes a vault secret name; `--upstream
name=https://…` adds any Bearer API (vault key `<NAME>_KEY`).

The child environment contains `*_API_KEY=grille-brokered` and a
`*_BASE_URL` pointing at the broker — so the tool must honor a base-URL
override. `gh` hardcodes api.github.com and cannot be brokered this way.
This is a base-URL broker, not a TLS MITM; no CA trust needed.

## Inject

Run one process with vault secrets in its environment - nothing on disk,
nothing in argv, parent shell unchanged:

```bash
grille inject -- npm run dev                      # all vault secrets
grille inject --env-file .env -- npm start        # resolve grille:// refs
```

An env-file can mix literals and refs:

```dotenv
DATABASE_URL=postgres://localhost/app
STRIPE_KEY=grille://STRIPE_KEY
```

## Stack

Operator surface for a compose deployment (`--dir`, defaults to cwd):

```bash
grille stack up                  # docker compose up -d
grille stack up --vault          # materialize .env from the vault, remove after
grille stack status | logs [svc] | down | pull
grille stack backup              # pg_dump → ./backups (storage: scripts/backup.sh)
```

`stack up --vault` refuses to overwrite an existing `.env` without `--force`
(the original is restored after the run). For a full backup including the
storage volume, `scripts/backup.sh` remains the tool.

## For AI agents

Fetch one named value when you need it. Do not paste it into chat and do
not write it to a `.env` file. Lists omit passwords. Project reveals are
audit-logged. The local vault must be unlocked (`grille vault unlock`).

- **Read** — `grille_vault_get` / `grille secrets get` for a local secret,
  `grille_secrets_get` for a project secret, `grille_logins_get` (or
  `grille logins get`) for a username and password. `remote: true` /
  `--remote` selects the project vault.
- **Store a login** — `grille_logins_set` or `grille logins set <app>`.
  The app id is stable. Use it again when the port changes.
- **Wrapped** — `grille agent … -- claude` still attaches API tokens on
  the wire for providers that honor a base-URL override. Form logins need
  the read path above, because the broker cannot type into a website.
- **Inject** — `grille_vault_exec` still runs an allow-listed command with
  a secret in its environment, for tools that read env and must not print it.
