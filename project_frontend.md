# Grille - Frontend Architecture

Authoritative architecture spec for `apps/frontend`. The dashboard is a calm, fast, keyboard-first SolidJS console built around the Cardan turning-grille metaphor: bottle-green ciphertext ground, chamfered plates, and warm lamp-brass highlights strictly reserved for what is active, lit, or next.

## Stack

- **Framework**: SolidJS 1.9 + TypeScript (strict)
- **Bundler**: Vite 8 + `@tailwindcss/vite` (Tailwind CSS v4) + `vite-plugin-pwa`
- **API client**: `@grille/api-client` (generated from `apps/backend/openapi/openapi.yaml`)
- **Auth client**: `better-auth/solid` with `adminClient` plugin
- **Typography**: Self-hosted variable fonts `@fontsource-variable/martian-mono` (headings, key cells, cipher noise, code) and `@fontsource-variable/schibsted-grotesk` (body UI)
- **Testing**: Vitest 3 + jsdom + `@solidjs/testing-library`

## Directory Structure

```
apps/frontend/src/
  app/          Shell, Gate, Line, read-line parser, nav registry, session, workspace context, fetch/SSE helpers
  cipher/       Fleissner 8x8 turning grille, Mark/Wordmark, CipherBand, Decipher, Sealed countdown, seeded noise
  features/     15 independent feature modules:
                  overview, databases, collections, storage, functions,
                  schedules, connections, telemetry, audit,
                  agents, vault, members, signins, projects, settings
  lib/          API config, auth client, demo-mode (full OpenAPI parity), documentQuery, schedule, slug, audit, needs, env-file, format, invoke, views
  ui/           Shared primitives: controls (Button, IconButton, DeleteButton, CopyButton, Input, Textarea, Select, Check, Choice), layout (PageIntro, Plate, Tag, Table, Empty, Loading, Failed, Sheet, SheetForm), square-cap icons
```

## Core Design System (`src/index.css`)

- **Dark theme (default)**: `--ground: #0e231e`, `--plate: #14302a`, `--raised: #1d4038`, `--line: #2a5246`, `--well: #0a1b17`, `--text: #eef4e6`, `--soft: #a6c6b6`, `--lamp: #ffd76a`, `--signal: #6fe0a0`, `--alarm: #ff8a6c`.
- **Light theme**: `--ground: #dfe8dc`, `--plate: #f3f7ef`, `--raised: #ffffff`, `--line: #bccdbd`, `--well: #e8efe4`, `--text: #10241e`, `--soft: #456055`, `--accent: #0f4a3a`, `--lamp: #ffd76a`, `--signal: #0b7a47`, `--alarm: #b3361a`.
- **Shape**: Chamfered top-right corner on plates and primary buttons (`linear-gradient(225deg, transparent ...)`). Zero rounded-pill clutter.
- **Motion**: Subtle cipher decipher settling on page headers, `The Line` output, and revealed secrets. Fully disabled under `prefers-reduced-motion: reduce`.

## Navigation and State

- **Hash routing**: `src/lib/views.ts` is the single source of truth for view IDs, URL hashes (`#telemetry`), document titles, rail navigation (`src/app/nav.ts`), and `g+<letter>` keyboard chords.
- **Workspace context (`src/app/workspace.tsx`)**: owns active org/project (persisted in `localStorage`), theme, permission predicates (`canOrg`, `canAdmin`, `canWrite`, `isInstanceAdmin`), action busy tracking, Line log, and the one-time `KeySheet` modal.
- **Demo mode (`?demo=true`)**: `api(Service)` transparently returns `demoService`, which mirrors the exact parameter and return contracts of `@grille/api-client` across all 15 views.

## Safety and UX Guarantees

- **The Line (`Ctrl+K`)**: deterministic parser (`read-line.ts`), zero LLM calls, displays exact execution plan before Enter, rejects destructive verbs (`delete`, `drop`, `revoke`, `rm`), defaults keys to `read`, refuses `KEY=value` secrets in `seal`.
- **Two-step destructive confirmation**: row deletions use `DeleteButton` (arm for 3s, confirm on second press); project/org deletions use dedicated confirmation `Sheet` dialogs.
- **Auto-sealing secrets**: `Sealed` displays deterministic name-seeded cipher groups and re-seals revealed plaintext after 12 seconds.
- **Responsive tables**: wide grids automatically stack into labeled records (`data-label`) below `900px` with zero horizontal overflow at `390px`; raw SQL grids keep horizontal scroll via `.table-raw`.
- **Accessibility**: native `<dialog>` sheets for focus trap and Escape handling, skip link, `aria-current`, `aria-live` on The Line plan output, screen-reader-only text paired with cipher animations.
