import type { ViewType } from "../lib/views";

export interface NavEntry {
  id: ViewType;
  label: string;
  /** Shown on the key cell. Press g, then this letter. */
  key: string;
  /** Other words the Line accepts for this page. */
  words: readonly string[];
}

export const NAV: readonly { title: string; entries: readonly NavEntry[] }[] = [
  { title: "", entries: [{ id: "dashboard", label: "Overview", key: "O", words: ["home", "dashboard", "start"] }] },
  {
    title: "Data",
    entries: [
      { id: "databases", label: "Databases", key: "D", words: ["database", "db", "sql", "query", "tables"] },
      { id: "collections", label: "Collections", key: "C", words: ["collection", "documents", "docs", "json"] },
      { id: "storage", label: "Storage", key: "S", words: ["files", "buckets", "bucket", "objects", "uploads"] },
    ],
  },
  {
    title: "Run",
    entries: [
      { id: "functions", label: "Functions", key: "F", words: ["function", "code"] },
      { id: "automation", label: "Schedules", key: "H", words: ["schedule", "automation", "jobs", "cron", "events", "live events"] },
      { id: "integrations", label: "Connections", key: "N", words: ["integrations", "webhooks", "hooks", "alerts", "connectors", "analytics"] },
    ],
  },
  {
    title: "Watch",
    entries: [
      { id: "telemetry", label: "Telemetry", key: "T", words: ["errors", "issues", "metrics", "logs", "monitoring"] },
      { id: "audit", label: "Audit", key: "U", words: ["audit log", "history", "activity", "trail"] },
    ],
  },
  {
    title: "Access",
    entries: [
      { id: "agents", label: "Agents", key: "A", words: ["agent", "keys", "api keys", "key", "scopes", "mcp"] },
      { id: "vault", label: "Vault", key: "V", words: ["secrets", "secret", "logins", "passwords", "env"] },
      { id: "members", label: "Members", key: "M", words: ["people", "team", "invitations", "invites"] },
      { id: "auth", label: "Sign-ins", key: "I", words: ["auth", "accounts", "users", "authentication", "sign ins"] },
    ],
  },
  {
    title: "Workspace",
    entries: [
      { id: "projects", label: "Projects", key: "P", words: ["project"] },
      { id: "settings", label: "Settings", key: "E", words: ["setup", "organization", "instance", "preferences", "mail"] },
    ],
  },
];

export const NAV_ENTRIES: readonly NavEntry[] = NAV.flatMap((group) => group.entries);

export function navEntry(view: ViewType): NavEntry {
  return NAV_ENTRIES.find((entry) => entry.id === view) ?? NAV_ENTRIES[0];
}
