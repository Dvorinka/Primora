import { describe, expect, it } from "vitest";
import { readLine, type Known } from "../read-line";

const known: Known = {
  projects: [
    { id: "p1", name: "Production API", slug: "production-api" },
    { id: "p2", name: "Mobile App", slug: "mobile-app" },
  ],
  jobs: [{ id: "j1", name: "nightly-rollup" }],
  functions: [{ id: "f1", name: "resize-image" }],
};

describe("readLine", () => {
  it("parses navigation, theme, help, and clear", () => {
    expect(readLine("open telemetry", known).intent).toEqual({ do: "open", view: "telemetry" });
    expect(readLine("please go to the vault!", known).intent).toEqual({ do: "open", view: "vault" });
    expect(readLine("theme light", known).intent).toEqual({ do: "theme", to: "light" });
    expect(readLine("dark", known).intent).toEqual({ do: "theme", to: "dark" });
    expect(readLine("help", known).intent).toEqual({ do: "help" });
    expect(readLine("clear", known).intent).toEqual({ do: "clear" });
  });

  it("defaults keys to read and accepts explicit scopes", () => {
    expect(readLine("key ci-bot", known).intent).toEqual({ do: "key", name: "ci-bot", scope: "read" });
    expect(readLine("cut key ci-deploy write", known).intent).toEqual({ do: "key", name: "ci-deploy", scope: "write" });
  });

  it("refuses plaintext secrets in seal", () => {
    expect(readLine("seal STRIPE_SECRET=sk_live_123", known).intent).toBeUndefined();
    expect(readLine("seal STRIPE_SECRET", known).intent).toEqual({ do: "seal", name: "STRIPE_SECRET" });
  });

  it("creates buckets, collections, and projects with derived slugs", () => {
    expect(readLine("create bucket User Avatars public", known).intent).toEqual({
      do: "bucket",
      name: "User Avatars",
      slug: "user-avatars",
      visibility: "public",
    });
    expect(readLine("new collection Blog Posts", known).intent).toEqual({
      do: "collection",
      name: "Blog Posts",
      slug: "blog-posts",
    });
    expect(readLine("make project Edge API", known).intent).toEqual({
      do: "project",
      name: "Edge API",
      slug: "edge-api",
    });
  });

  it("runs schedules vs invokes functions, switches projects, invites, and finds", () => {
    expect(readLine("run nightly-rollup", known).intent).toEqual({ do: "run", id: "j1", name: "nightly-rollup" });
    expect(readLine("run resize-image", known).intent).toEqual({ do: "invoke", id: "f1", name: "resize-image" });
    expect(readLine("switch to Mobile App", known).intent).toEqual({ do: "switch", id: "p2", name: "Mobile App" });
    expect(readLine("invite sam@example.com as admin", known).intent).toEqual({
      do: "invite",
      email: "sam@example.com",
      role: "admin",
    });
    expect(readLine("find avatars", known).intent).toEqual({ do: "find", text: "avatars" });
  });

  it("enforces custom.* prefix for publish and rejects destructive verbs", () => {
    expect(readLine("publish issue.created", known).intent).toBeUndefined();
    expect(readLine("publish custom.deploy.done", known).intent).toEqual({
      do: "publish",
      type: "custom.deploy.done",
    });
    for (const cmd of ["delete bucket avatars", "drop table users", "revoke key ci", "rm secret FOO"]) {
      expect(readLine(cmd, known).intent).toBeUndefined();
    }
  });
});
