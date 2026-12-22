import { AuditLog, AlertRule, OrganizationInvitation, ScheduledJob } from "@grille/api-client";
import { describe, expect, it } from "vitest";
import { actor, auditSentence, traffic } from "../audit";
import { needs } from "../needs";

describe("audit helpers", () => {
  it("formats readable sentences and actors", () => {
    expect(auditSentence({ action: "bucket.created", resource_id: "b-1", metadata: { slug: "avatars" } })).toBe(
      "created the bucket avatars",
    );
    expect(auditSentence({ action: "secret.revealed", resource_id: "STRIPE_SECRET", metadata: {} })).toBe(
      "opened the secret STRIPE_SECRET",
    );
    expect(auditSentence({ action: "deploy.marker", resource_id: "v0.8.5", metadata: { name: "v0.8.5" } })).toBe(
      "recorded deploy v0.8.5",
    );
    expect(actor({ actor_type: AuditLog.actor_type.SYSTEM, actor_name: "" })).toBe("Grille");
    expect(actor({ actor_type: AuditLog.actor_type.API_KEY, actor_name: "" })).toBe("A deleted key");
  });

  it("buckets the last 24 hours busiest first", () => {
    const now = Date.parse("2026-12-22T12:00:00Z");
    const lanes = traffic(
      [
        {
          id: "1",
          created_at: "2026-12-22T11:30:00Z",
          action: "object.uploaded",
          resource_type: "object",
          resource_id: "a",
          request_id: "r1",
          metadata: {},
          actor_type: AuditLog.actor_type.API_KEY,
          actor_name: "ci-bot",
        },
        {
          id: "2",
          created_at: "2026-12-22T10:30:00Z",
          action: "object.uploaded",
          resource_type: "object",
          resource_id: "b",
          request_id: "r2",
          metadata: {},
          actor_type: AuditLog.actor_type.API_KEY,
          actor_name: "ci-bot",
        },
        {
          id: "3",
          created_at: "2026-12-20T00:00:00Z",
          action: "bucket.created",
          resource_type: "bucket",
          resource_id: "c",
          request_id: "r3",
          metadata: {},
          actor_type: AuditLog.actor_type.USER,
          actor_name: "Alice",
        },
      ],
      now,
    );
    expect(lanes.length).toBe(1);
    expect(lanes[0].name).toBe("ci-bot");
    expect(lanes[0].agent).toBe(true);
    expect(lanes[0].total).toBe(2);
    expect(lanes[0].hours[23]).toBe(1);
    expect(lanes[0].hours[22]).toBe(1);
  });
});

describe("needs", () => {
  it("prioritizes firing alerts and failed jobs ahead of warnings", () => {
    const now = Date.parse("2026-12-22T12:00:00Z");
    const items = needs(
      {
        alerts: [
          {
            id: "a1",
            project_id: "p1",
            name: "api_down",
            kind: AlertRule.kind.ERROR_SPIKE,
            config: {},
            enabled: true,
            firing: ["api"],
            created_at: "",
            updated_at: "",
          },
        ],
        issues: [],
        jobs: [
          {
            id: "j1",
            project_id: "p1",
            name: "nightly",
            schedule: "0 3 * * *",
            url: "https://example.com",
            payload: {},
            enabled: true,
            has_secret: false,
            last_run_at: "2026-12-22T11:00:00Z",
            last_status: ScheduledJob.last_status.FAILED,
          },
        ],
        keys: [
          {
            id: "k1",
            project_id: "p1",
            name: "old-admin",
            prefix: "prm_1",
            scopes: ["admin"],
            last_used_at: "2026-10-01T00:00:00Z",
            revoked_at: null,
          },
        ],
        invitations: [
          {
            id: "i1",
            organization_id: "o1",
            email: "sam@example.com",
            org_role: OrganizationInvitation.org_role.MEMBER,
            status: OrganizationInvitation.status.PENDING,
            expires_at: "2026-12-29T00:00:00Z",
            created_at: "",
            invited_by_user_id: "u1",
          },
        ],
      },
      now,
    );
    expect(items[0].tone).toBe("bad");
    expect(items[0].title).toContain("api_down");
    expect(items[1].title).toContain("nightly");
    expect(items.some((item) => item.tone === "warn" && item.title.includes("can do anything"))).toBe(true);
    expect(items.some((item) => item.tone === "warn" && item.title.includes("not used for a month"))).toBe(true);
    expect(items.some((item) => item.tone === "warn" && item.title.includes("invitation"))).toBe(true);
  });
});
