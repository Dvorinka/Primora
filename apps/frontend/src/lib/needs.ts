import type { AlertRule, ApiKey, OrganizationInvitation, ScheduledJob, TelemetryIssue } from "@grille/api-client";
import { plural, relative } from "./format";
import type { ViewType } from "./views";

export interface Need {
  tone: "bad" | "warn";
  title: string;
  detail: string;
  view: ViewType;
  action: string;
}

const DAY = 86_400_000;

/** What someone should look at now, worst first. Quiet projects get an empty list. */
export function needs(
  have: {
    alerts: readonly AlertRule[];
    issues: readonly TelemetryIssue[];
    jobs: readonly ScheduledJob[];
    keys: readonly ApiKey[];
    invitations: readonly OrganizationInvitation[];
  },
  now = Date.now(),
): Need[] {
  const list: Need[] = [];

  for (const rule of have.alerts) {
    if (rule.enabled && rule.firing.length > 0) {
      list.push({ tone: "bad", title: `The alert ${rule.name} is firing`, detail: rule.firing.join(", "), view: "integrations", action: "See alerts" });
    }
  }

  const recent = have.issues.filter((issue) => now - Date.parse(issue.last_seen) < DAY);
  for (const issue of recent.slice(0, 3)) {
    list.push({
      tone: "bad",
      title: issue.message || "An error without a message",
      detail: `${plural(issue.count, "time")}${issue.component_name ? ` in ${issue.component_name}` : ""}, last ${relative(issue.last_seen, now)}`,
      view: "telemetry",
      action: "See errors",
    });
  }
  if (recent.length > 3) {
    list.push({ tone: "bad", title: `${plural(recent.length - 3, "more error")} in the last day`, detail: "Grouped by cause", view: "telemetry", action: "See errors" });
  }

  for (const job of have.jobs) {
    if (job.enabled && job.last_status === "failed") {
      list.push({ tone: "bad", title: `The schedule ${job.name} failed`, detail: `Last run ${relative(job.last_run_at, now)}`, view: "automation", action: "See runs" });
    }
  }

  const live = have.keys.filter((key) => !key.revoked_at);
  // Keys made before scopes existed carry none, which the server treats as admin.
  const open = live.filter((key) => !key.scopes?.length || key.scopes.includes("admin"));
  if (open.length > 0) {
    list.push({
      tone: "warn",
      title: `${plural(open.length, "key")} can do anything here`,
      detail: `${open.map((key) => key.name).slice(0, 3).join(", ")}. A narrower key is safer if one leaks`,
      view: "agents",
      action: "Review keys",
    });
  }
  const stale = live.filter((key) => key.last_used_at && now - Date.parse(key.last_used_at) > 30 * DAY);
  if (stale.length > 0) {
    list.push({ tone: "warn", title: `${plural(stale.length, "key")} not used for a month`, detail: stale.map((key) => key.name).slice(0, 3).join(", "), view: "agents", action: "Review keys" });
  }

  const waiting = have.invitations.filter((invitation) => invitation.status === "pending");
  if (waiting.length > 0) {
    list.push({ tone: "warn", title: `${plural(waiting.length, "invitation")} waiting for an answer`, detail: waiting.map((invitation) => invitation.email).slice(0, 3).join(", "), view: "members", action: "See members" });
  }
  return list;
}
