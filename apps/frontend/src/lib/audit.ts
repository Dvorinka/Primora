import type { AuditLog } from "@grille/api-client";

const NOUNS: Record<string, string> = {
  api_key: "key",
  db_connection: "database connection",
  inbound_hook: "inbound hook",
  job: "schedule",
  "organization.member": "organization member",
  "project.member": "project member",
};
const VERBS: Record<string, string> = {
  run: "ran",
  set: "sealed",
  revealed: "opened",
  role_updated: "changed the role of",
  bootstrap: "set up",
  tested: "tested",
};

/** "bucket.created" on "avatars" reads as "created the bucket avatars". */
export function auditSentence(log: Pick<AuditLog, "action" | "resource_id" | "metadata">): string {
  const named = log.metadata?.name ?? log.metadata?.slug ?? log.metadata?.email ?? log.metadata?.app;
  const subject = typeof named === "string" && named ? named : /^[0-9a-f-]{36}$/i.test(log.resource_id) ? "" : log.resource_id;
  if (log.action === "deploy.marker") return `recorded deploy${subject ? ` ${subject}` : ""}`;
  const parts = log.action.split(".");
  const verb = parts.pop() ?? log.action;
  const noun = parts.join(".");
  return `${VERBS[verb] ?? verb.replace(/_/g, " ")} the ${NOUNS[noun] ?? noun.replace(/[._]/g, " ")}${subject ? ` ${subject}` : ""}`;
}

export function actor(log: Pick<AuditLog, "actor_type" | "actor_name">): string {
  if (log.actor_type === "system") return "Grille";
  return log.actor_name || (log.actor_type === "api_key" ? "A deleted key" : "Someone");
}

export interface Lane {
  name: string;
  agent: boolean;
  total: number;
  /** One count per hour, oldest first. */
  hours: number[];
}

/** Who did how much in each of the last 24 hours, busiest first. */
export function traffic(logs: readonly AuditLog[], now = Date.now()): Lane[] {
  const lanes = new Map<string, Lane>();
  for (const log of logs) {
    const age = Math.floor((now - Date.parse(log.created_at)) / 3_600_000);
    if (!(age >= 0 && age < 24)) continue;
    const id = `${log.actor_type}:${log.actor_name}`;
    let lane = lanes.get(id);
    if (!lane) {
      lane = { name: actor(log), agent: log.actor_type !== "user", total: 0, hours: new Array<number>(24).fill(0) };
      lanes.set(id, lane);
    }
    lane.total++;
    lane.hours[23 - age]++;
  }
  return [...lanes.values()].sort((a, b) => b.total - a.total);
}
