# @grille/mcp

Grille MCP stdio server - exposes the platform as `grille_*` tools to any
MCP client (Claude Desktop, Cursor, etc.).

## Build

```bash
npm run build --workspace @grille/mcp   # → dist/server.js
```

## Configure

Point your MCP client at `node dist/server.js`. The server shares the CLI's
config file - `grille login` once and both tools work. Env vars override:
`GRILLE_BASE_URL`, `GRILLE_API_KEY`, `GRILLE_ORG`, `GRILLE_PROJECT`.

## Tools

30+ `grille_*` tools covering organizations, projects, buckets, objects,
collections, API keys, integrations, webhooks, scheduled jobs, telemetry,
and audit: `grille_whoami`, `grille_list_projects`,
`grille_upload_object`, `grille_query_audit`, `grille_run_job`, …

Secrets and logins are encrypted at rest. An agent reads one named value
when it needs it, and does not paste that value into chat or a `.env` file.
Lists omit passwords. Project reveals are audit-logged.

- `grille_vault_status` / `grille_vault_list` / `grille_vault_get` —
  local vault. Get returns one secret. Requires `grille vault unlock`.
- `grille_vault_exec` — runs an allow-listed `grille` command with a
  vault secret in the child env (the secret is not in the command output).
  File/path flags are rejected. Loader hooks like `NODE_OPTIONS` are blocked.
- `grille_secrets_list` / `grille_secrets_set` / `grille_secrets_get` —
  project vault. Get reveals one secret and is audit-logged. Job payloads
  can still reference `secret://NAME`.
- `grille_logins_list` / `grille_logins_set` / `grille_logins_get` —
  username and password for a stable app id, local or `remote: true` for
  the project. The app id is not a host or a port.
