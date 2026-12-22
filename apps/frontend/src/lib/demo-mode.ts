/**
 * Demo mode - fully client-side workspace simulation mirroring the generated
 * @grille/api-client service contracts. Enabled via VITE_DEMO_MODE=true,
 * ?demo=true, or the "Look around with demo data" action.
 */

import {
  AuditLog,
  AlertRule,
  Function as GrilleFunction,
  FunctionRun,
  InboundHook,
  InstanceSetting,
  Integration,
  OrganizationInvitation,
  OrganizationMember,
  PresignedURL,
  ProjectMember,
  ScheduledJob,
  ScheduledJobRun,
  WebhookDelivery,
  EmailLogEntry,
  type ApiKey,
  type Bucket,
  type BucketObject,
  type BucketObjectListResponse,
  type Collection,
  type DBConnection,
  type DBTransferResponse,
  type DeployMarker,
  type Document,
  type FunctionDetailResponse,
  type IntegrationAnalytics,
  type IntegrationTestResult,
  type MeResponse,
  type MetricPoint,
  type OrganizationSummary,
  type Project,
  type ProjectLogin,
  type ProjectOverview,
  type ProjectSecret,
  type ScheduledJobCreateResponse,
  type TelemetryComponent,
  type TelemetryEvent,
  type TelemetryIssue,
  type TelemetryStats,
  type Webhook,
  type WebhookCreateResponse,
} from "@grille/api-client";
import { queryDocuments } from "./documentQuery";

const STORAGE_KEY = "grille_demo_mode";

export const isDemoMode = () => {
  if (import.meta.env.VITE_DEMO_MODE === "true") return true;
  const params = new URLSearchParams(window.location.search);
  if (params.get("demo") === "true") return true;
  try {
    return localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
};

export const enableDemoMode = () => {
  try {
    localStorage.setItem(STORAGE_KEY, "true");
  } catch {
    // Storage may be blocked; the query flag still activates demo mode.
  }
  window.location.search = "?demo=true";
};

export const disableDemoMode = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage block.
  }
  window.location.href = window.location.pathname;
};

export const demoSession = {
  user: {
    id: "demo-user-1",
    authSubject: "demo|demo-user-1",
    email: "demo@grille.dev",
    name: "Demo User",
    emailVerified: true,
    role: "admin",
  },
  session: {
    id: "demo-session-1",
    userId: "demo-user-1",
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    token: "demo-token",
    ipAddress: "127.0.0.1",
    userAgent: navigator.userAgent,
  },
};

/* ------------------------------------------------------------------ */
/* mutable demo state - mutations persist for the browser session      */
/* ------------------------------------------------------------------ */

const hour = 60 * 60 * 1000;
const day = 24 * hour;
const hoursAgo = (h: number) => new Date(Date.now() - h * hour).toISOString();
const ago = (days: number) => new Date(Date.now() - days * day).toISOString();
const inDays = (days: number) => new Date(Date.now() + days * day).toISOString();

let organizations: OrganizationSummary[] = [
  {
    id: "org-1",
    name: "Acme Corporation",
    slug: "acme-corp",
    membershipRole: "owner",
    projects: [
      {
        id: "proj-1",
        name: "Production API",
        slug: "production-api",
        description: "Main production API, storage, automation, and telemetry.",
        membershipRole: "admin",
      },
      {
        id: "proj-2",
        name: "Mobile App",
        slug: "mobile-app",
        description: "iOS and Android client backend.",
        membershipRole: "developer",
      },
    ],
  },
];

let projectRetention: Record<string, { events: number; audit: number; webhook: number }> = {
  "proj-1": { events: 90, audit: 90, webhook: 90 },
  "proj-2": { events: 30, audit: 90, webhook: 30 },
};

let orgMembers: OrganizationMember[] = [
  {
    user_id: "demo-user-1",
    name: "Demo User",
    email: "demo@grille.dev",
    email_verified: true,
    role: OrganizationMember.role.OWNER,
    joined_at: ago(90),
  },
  {
    user_id: "user-2",
    name: "Alice Johnson",
    email: "alice@example.com",
    email_verified: true,
    role: OrganizationMember.role.ADMIN,
    joined_at: ago(60),
  },
  {
    user_id: "user-3",
    name: "Bob Smith",
    email: "bob@example.com",
    email_verified: false,
    role: OrganizationMember.role.MEMBER,
    joined_at: ago(30),
  },
];

let invitations: OrganizationInvitation[] = [
  {
    id: "inv-1",
    organization_id: "org-1",
    email: "charlie@example.com",
    org_role: OrganizationInvitation.org_role.MEMBER,
    project_id: null,
    project_name: null,
    project_role: null,
    status: OrganizationInvitation.status.PENDING,
    expires_at: inDays(7),
    created_at: ago(2),
    invited_by_user_id: "demo-user-1",
    accepted_at: null,
  },
  {
    id: "inv-2",
    organization_id: "org-1",
    email: "diana@example.com",
    org_role: OrganizationInvitation.org_role.MEMBER,
    project_id: "proj-1",
    project_name: "Production API",
    project_role: OrganizationInvitation.project_role.DEVELOPER,
    status: OrganizationInvitation.status.PENDING,
    expires_at: inDays(5),
    created_at: ago(1),
    invited_by_user_id: "demo-user-1",
    accepted_at: null,
  },
];

let projectMembers: ProjectMember[] = [
  {
    user_id: "demo-user-1",
    name: "Demo User",
    email: "demo@grille.dev",
    email_verified: true,
    role: ProjectMember.role.ADMIN,
    joined_at: ago(90),
  },
  {
    user_id: "user-2",
    name: "Alice Johnson",
    email: "alice@example.com",
    email_verified: true,
    role: ProjectMember.role.DEVELOPER,
    joined_at: ago(60),
  },
  {
    user_id: "user-3",
    name: "Bob Smith",
    email: "bob@example.com",
    email_verified: false,
    role: ProjectMember.role.VIEWER,
    joined_at: ago(30),
  },
];

export interface DemoAuthUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: string;
  banned: boolean;
  createdAt: string;
}

let authUsers: DemoAuthUser[] = [
  { id: "demo-user-1", name: "Demo User", email: "demo@grille.dev", emailVerified: true, role: "admin", banned: false, createdAt: ago(90) },
  { id: "user-2", name: "Alice Johnson", email: "alice@example.com", emailVerified: true, role: "user", banned: false, createdAt: ago(60) },
  { id: "user-3", name: "Bob Smith", email: "bob@example.com", emailVerified: false, role: "user", banned: false, createdAt: ago(30) },
  { id: "user-4", name: "Carol White", email: "carol@example.com", emailVerified: true, role: "user", banned: true, createdAt: ago(14) },
];

let apiKeys: ApiKey[] = [
  {
    id: "key-1",
    project_id: "proj-1",
    name: "ci-deploy",
    prefix: "prm_9c41de",
    scopes: ["write"],
    last_used_at: hoursAgo(1.2),
    revoked_at: null,
  },
  {
    id: "key-2",
    project_id: "proj-1",
    name: "telemetry-agent",
    prefix: "prm_7f2a9c",
    scopes: ["ingest"],
    last_used_at: hoursAgo(0.4),
    revoked_at: null,
  },
  {
    id: "key-3",
    project_id: "proj-1",
    name: "legacy-ops",
    prefix: "prm_3a18bf",
    scopes: ["admin"],
    last_used_at: ago(38),
    revoked_at: null,
  },
  {
    id: "key-4",
    project_id: "proj-1",
    name: "old-integration",
    prefix: "prm_11be04",
    scopes: ["read"],
    last_used_at: ago(45),
    revoked_at: ago(7),
  },
];

let buckets: Bucket[] = [
  { id: "bucket-1", project_id: "proj-1", name: "User Avatars", slug: "avatars", visibility: "public" },
  { id: "bucket-2", project_id: "proj-1", name: "Documents", slug: "documents", visibility: "private" },
  { id: "bucket-3", project_id: "proj-1", name: "Media Files", slug: "media", visibility: "public" },
];

let objects: BucketObject[] = [
  { id: "obj-1", bucket_id: "bucket-1", object_key: "profile/user-123.jpg", content_type: "image/jpeg", size_bytes: 245678, checksum_sha256: "a1b2c3d4e5f60718", created_at: ago(12) },
  { id: "obj-2", bucket_id: "bucket-1", object_key: "profile/user-456.png", content_type: "image/png", size_bytes: 189234, checksum_sha256: "d4e5f6a1b2c39012", created_at: ago(9) },
  { id: "obj-3", bucket_id: "bucket-1", object_key: "docs/README.md", content_type: "text/markdown", size_bytes: 2048, checksum_sha256: "345fed789abc0123", created_at: ago(3) },
  { id: "obj-4", bucket_id: "bucket-2", object_key: "reports/q4-summary.pdf", content_type: "application/pdf", size_bytes: 1234567, checksum_sha256: "789abc123def4560", created_at: ago(20) },
  { id: "obj-5", bucket_id: "bucket-2", object_key: "config/settings.json", content_type: "application/json", size_bytes: 4567, checksum_sha256: "def0123456789abc", created_at: ago(15) },
  { id: "obj-6", bucket_id: "bucket-3", object_key: "releases/banner.svg", content_type: "image/svg+xml", size_bytes: 1842, checksum_sha256: "bb11223344556677", created_at: ago(1) },
];

let auditLogs: AuditLog[] = [
  {
    id: "log-1",
    created_at: hoursAgo(0.5),
    action: "secret.revealed",
    resource_type: "secret",
    resource_id: "STRIPE_SECRET",
    request_id: "req-8120aa",
    actor_type: AuditLog.actor_type.API_KEY,
    actor_name: "ci-deploy",
    metadata: { name: "STRIPE_SECRET" },
  },
  {
    id: "log-2",
    created_at: hoursAgo(1.2),
    action: "document.created",
    resource_type: "document",
    resource_id: "doc-1",
    request_id: "req-7fa12b",
    actor_type: AuditLog.actor_type.API_KEY,
    actor_name: "ci-deploy",
    metadata: { collection: "posts", name: "Hello Grille" },
  },
  {
    id: "log-3",
    created_at: hoursAgo(2.1),
    action: "object.uploaded",
    resource_type: "object",
    resource_id: "profile/user-123.jpg",
    request_id: "req-abc123",
    actor_type: AuditLog.actor_type.USER,
    actor_name: "Demo User",
    metadata: { bucket: "avatars", size_bytes: 245678 },
  },
  {
    id: "log-4",
    created_at: hoursAgo(3.4),
    action: "job.run",
    resource_type: "job",
    resource_id: "demo-job-1",
    request_id: "req-run901",
    actor_type: AuditLog.actor_type.SYSTEM,
    actor_name: "",
    metadata: { name: "nightly-rollup", status: "success" },
  },
  {
    id: "log-5",
    created_at: hoursAgo(5.0),
    action: "api_key.created",
    resource_type: "api_key",
    resource_id: "key-1",
    request_id: "req-def456",
    actor_type: AuditLog.actor_type.USER,
    actor_name: "Alice Johnson",
    metadata: { name: "ci-deploy" },
  },
  {
    id: "log-6",
    created_at: hoursAgo(6.2),
    action: "deploy.marker",
    resource_type: "deploy",
    resource_id: "v0.8.5",
    request_id: "req-dep004",
    actor_type: AuditLog.actor_type.API_KEY,
    actor_name: "ci-deploy",
    metadata: { name: "v0.8.5", environment: "production" },
  },
  {
    id: "log-7",
    created_at: hoursAgo(9.0),
    action: "bucket.created",
    resource_type: "bucket",
    resource_id: "bucket-3",
    request_id: "req-jkl012",
    actor_type: AuditLog.actor_type.USER,
    actor_name: "Demo User",
    metadata: { slug: "media", visibility: "public" },
  },
  {
    id: "log-8",
    created_at: hoursAgo(11.3),
    action: "function.invoked",
    resource_type: "function",
    resource_id: "f1",
    request_id: "req-fn442",
    actor_type: AuditLog.actor_type.API_KEY,
    actor_name: "telemetry-agent",
    metadata: { name: "resize-image", duration_ms: 84 },
  },
  {
    id: "log-9",
    created_at: hoursAgo(14.5),
    action: "document.updated",
    resource_type: "document",
    resource_id: "doc-2",
    request_id: "req-doc301",
    actor_type: AuditLog.actor_type.USER,
    actor_name: "Alice Johnson",
    metadata: { name: "Draft: storage guide" },
  },
  {
    id: "log-10",
    created_at: hoursAgo(17.1),
    action: "secret.set",
    resource_type: "secret",
    resource_id: "RESEND_API_KEY",
    request_id: "req-sec002",
    actor_type: AuditLog.actor_type.USER,
    actor_name: "Demo User",
    metadata: { name: "RESEND_API_KEY" },
  },
  {
    id: "log-11",
    created_at: ago(1.5),
    action: "invitation.created",
    resource_type: "invitation",
    resource_id: "inv-1",
    request_id: "req-ghi789",
    actor_type: AuditLog.actor_type.USER,
    actor_name: "Demo User",
    metadata: { email: "charlie@example.com", role: "member" },
  },
  {
    id: "log-12",
    created_at: ago(3),
    action: "api_key.revoked",
    resource_type: "api_key",
    resource_id: "key-4",
    request_id: "req-mno345",
    actor_type: AuditLog.actor_type.USER,
    actor_name: "Alice Johnson",
    metadata: { name: "old-integration" },
  },
];

let collections: Collection[] = [
  {
    id: "col-1",
    project_id: "proj-1",
    name: "Posts",
    slug: "posts",
    description: "Blog posts and release notes",
    schema: {},
    created_at: ago(40),
    updated_at: ago(2),
  },
  {
    id: "col-2",
    project_id: "proj-1",
    name: "Feature flags",
    slug: "feature-flags",
    description: "Runtime rollout switches",
    schema: {},
    created_at: ago(20),
    updated_at: ago(1),
  },
];

let documents: Document[] = [
  {
    id: "doc-1",
    collection_id: "col-1",
    data: { title: "Hello Grille", status: "published", views: 1240, meta: { city: "Prague" } },
    created_at: ago(10),
    updated_at: ago(1),
  },
  {
    id: "doc-2",
    collection_id: "col-1",
    data: { title: "Draft: storage guide", status: "draft", views: 0, meta: { city: "Brno" } },
    created_at: ago(5),
    updated_at: ago(5),
  },
  {
    id: "doc-3",
    collection_id: "col-2",
    data: { name: "new-grille-ui", enabled: true, rollout: 100 },
    created_at: ago(4),
    updated_at: ago(0.5),
  },
];

let dbConnections: DBConnection[] = [
  {
    id: "dbc-1",
    project_id: "proj-1",
    name: "platform-postgres",
    db_type: "postgres",
    host: "postgres",
    port: 5432,
    database: "grille",
    username: "grille",
    ssl: false,
    is_managed: true,
    has_password: true,
  },
  {
    id: "dbc-2",
    project_id: "proj-1",
    name: "warehouse",
    db_type: "postgres",
    host: "db.example.internal",
    port: 5432,
    database: "analytics",
    username: "grille_read",
    ssl: true,
    is_managed: false,
    has_password: true,
  },
  {
    id: "dbc-3",
    project_id: "proj-1",
    name: "cache",
    db_type: "redis",
    host: "dragonfly",
    port: 6379,
    database: "",
    username: "",
    ssl: null,
    is_managed: true,
    has_password: false,
  },
];

let demoComponents: TelemetryComponent[] = [
  { id: "cmp-1", name: "web", kind: "frontend", last_seen_at: hoursAgo(0.2), last_status: "up", errors_24h: 0, events_24h: 88, meta: {} },
  { id: "cmp-2", name: "api", kind: "backend", last_seen_at: hoursAgo(0.1), last_status: "degraded", errors_24h: 4, events_24h: 120, meta: {} },
  { id: "cmp-3", name: "worker", kind: "backend", last_seen_at: hoursAgo(0.4), last_status: "up", errors_24h: 0, events_24h: 60, meta: {} },
];

let demoEvents: TelemetryEvent[] = [
  { id: 42, project_id: "proj-1", component_id: "cmp-2", component_name: "api", type: "error", severity: "error", message: "TypeError: Cannot read properties of undefined (reading 'id')", payload: { stack: "at getUser (api/src/users.ts:41)" }, fingerprint: "a1b2c3d4e5f60718", ts: hoursAgo(0.3) },
  { id: 41, project_id: "proj-1", component_id: "cmp-2", component_name: "api", type: "metric", severity: "info", message: "", payload: { name: "http.req.ms", value: 132, route: "/projects" }, fingerprint: "", ts: hoursAgo(0.5) },
  { id: 40, project_id: "proj-1", component_id: "cmp-1", component_name: "web", type: "log", severity: "warn", message: "Slow route render: /databases", payload: { ms: 940 }, fingerprint: "", ts: hoursAgo(0.8) },
  { id: 39, project_id: "proj-1", component_id: "cmp-3", component_name: "worker", type: "heartbeat", severity: "info", message: "", payload: { status: "up" }, fingerprint: "", ts: hoursAgo(1.0) },
  { id: 38, project_id: "proj-1", component_id: "cmp-1", component_name: "web", type: "event", severity: "info", message: "checkout.completed", payload: { total: 129 }, fingerprint: "", ts: hoursAgo(1.5) },
  { id: 37, project_id: "proj-1", component_id: "cmp-2", component_name: "api", type: "error", severity: "error", message: "TypeError: Cannot read properties of undefined (reading 'id')", payload: { stack: "at getUser (api/src/users.ts:41)" }, fingerprint: "a1b2c3d4e5f60718", ts: hoursAgo(3.5) },
];

const demoTables = [
  "users",
  "organizations",
  "projects",
  "api_keys",
  "audit_logs",
  "buckets",
  "bucket_objects",
  "collections",
  "documents",
];

const demoColumns: Record<string, string[][]> = {
  users: [
    ["id", "uuid", "NO", "PK"],
    ["email", "text", "NO", "UNIQUE"],
    ["name", "text", "YES", ""],
    ["created_at", "timestamptz", "NO", ""],
  ],
  projects: [
    ["id", "uuid", "NO", "PK"],
    ["organization_id", "uuid", "NO", "FK"],
    ["name", "text", "NO", ""],
    ["slug", "text", "NO", "UNIQUE"],
  ],
};

let demoSecrets: (ProjectSecret & { value: string })[] = [
  {
    id: "sec-1",
    name: "STRIPE_SECRET",
    value: "sk_demo_51P9xGrilleExampleKey001",
    url: "https://dashboard.stripe.com",
    notes: "Test mode secret for billing webhooks",
    created_at: ago(14),
    updated_at: ago(2),
  },
  {
    id: "sec-2",
    name: "RESEND_API_KEY",
    value: "re_demo_GrilleMailTransportKey002",
    url: "https://resend.com/api-keys",
    notes: "Outbound invitation emails",
    created_at: ago(10),
    updated_at: ago(1),
  },
  {
    id: "sec-3",
    name: "WEBHOOK_SIGNING_SALT",
    value: "whsalt_demo_9f2a1c4e8b7d60",
    url: "",
    notes: "Referenced as secret://WEBHOOK_SIGNING_SALT",
    created_at: ago(5),
    updated_at: ago(5),
  },
];

let demoLogins: (ProjectLogin & { password: string })[] = [
  {
    id: "lgn-1",
    app: "production-api",
    username: "qa-bot@acme.dev",
    password: "demo-vault-password-2026",
    origin: "https://api.acme.dev",
    notes: "Read-only smoke verification account",
    created_at: ago(8),
    updated_at: ago(1),
  },
  {
    id: "lgn-2",
    app: "staging-admin",
    username: "staging@acme.dev",
    password: "demo-staging-pass-4910",
    origin: "https://staging.acme.dev",
    notes: "Staging dashboard operator",
    created_at: ago(4),
    updated_at: ago(4),
  },
];

const STARTER_FN_CODE = `// Payload arrives on stdin and as GRILLE_PAYLOAD.
const input = JSON.parse(await new Response(Bun.stdin.stream()).text() || "{}");
console.log(JSON.stringify({ ok: true, received: input, at: new Date().toISOString() }));
`;

let demoFunctions: (GrilleFunction & { code: string })[] = [
  {
    id: "fn-1",
    name: "resize-image",
    runtime: GrilleFunction.runtime.BUN,
    enabled: true,
    event_pattern: "object.created",
    code: STARTER_FN_CODE,
    created_at: ago(18),
    updated_at: ago(2),
  },
  {
    id: "fn-2",
    name: "sync-billing",
    runtime: GrilleFunction.runtime.DENO,
    enabled: false,
    event_pattern: "",
    code: `const raw = await new Response(Deno.stdin.readable).text();\nconsole.log(JSON.stringify({ synced: true, bytes: raw.length }));\n`,
    created_at: ago(11),
    updated_at: ago(6),
  },
];

let demoFunctionRuns: Record<string, FunctionRun[]> = {
  "fn-1": [
    {
      id: "fnr-1",
      trigger: FunctionRun.trigger.EVENT,
      status: FunctionRun.status.SUCCESS,
      exit_code: 0,
      stdout: '{"ok":true,"received":{"object_key":"profile/user-123.jpg"}}',
      stderr: "",
      duration_ms: 84,
      created_at: hoursAgo(2),
    },
    {
      id: "fnr-2",
      trigger: FunctionRun.trigger.MANUAL,
      status: FunctionRun.status.ERROR,
      exit_code: 1,
      stdout: "",
      stderr: "Error: unsupported image format .bmp",
      duration_ms: 39,
      created_at: ago(1),
    },
  ],
  "fn-2": [],
};

let demoAlertRules: AlertRule[] = [
  {
    id: "alr-1",
    project_id: "proj-1",
    name: "api_error_spike",
    kind: AlertRule.kind.ERROR_SPIKE,
    config: { component: "api", threshold_count: 3, window_minutes: 15 },
    enabled: true,
    firing: ["api"],
    created_at: ago(12),
    updated_at: hoursAgo(0.5),
  },
  {
    id: "alr-2",
    project_id: "proj-1",
    name: "worker_heartbeat",
    kind: AlertRule.kind.HEARTBEAT_SILENCE,
    config: { component: "worker", threshold_minutes: 5 },
    enabled: true,
    firing: [],
    created_at: ago(12),
    updated_at: ago(12),
  },
];

let demoInboundHooks: InboundHook[] = [
  {
    id: "inh-1",
    project_id: "proj-1",
    name: "github_ci",
    token: "inh_demo_7a91c3e2b04d",
    url: `${window.location.origin}/api/v1/hooks/inh_demo_7a91c3e2b04d`,
    mode: InboundHook.mode.EVENT,
    has_secret: true,
    enabled: true,
    last_received_at: hoursAgo(3),
    created_at: ago(10),
  },
];

let demoEmailLog: EmailLogEntry[] = [
  {
    id: "eml-1",
    template: "invitation",
    to_email: "charlie@example.com",
    subject: "You have been invited to Acme Corporation on Grille",
    status: EmailLogEntry.status.SENT,
    created_at: ago(2),
  },
  {
    id: "eml-2",
    template: "invitation",
    to_email: "diana@example.com",
    subject: "You have been invited to Acme Corporation on Grille",
    status: EmailLogEntry.status.SENT,
    created_at: ago(1),
  },
  {
    id: "eml-3",
    template: "invitation",
    to_email: "bounce@invalid.local",
    subject: "You have been invited to Acme Corporation on Grille",
    status: EmailLogEntry.status.FAILED,
    error: "SMTP 550 mailbox unavailable",
    created_at: ago(5),
  },
];

let demoInstanceSettings: InstanceSetting[] = [
  { key: "auth.signup_enabled", type: InstanceSetting.type.BOOL, secret: false, is_set: false, source: InstanceSetting.source.DEFAULT, value: false },
  { key: "mail.from", type: InstanceSetting.type.STRING, secret: false, is_set: false, source: InstanceSetting.source.ENV, value: "Grille <no-reply@grille.local>" },
  { key: "mail.smtp_host", type: InstanceSetting.type.STRING, secret: false, is_set: true, source: InstanceSetting.source.APP, value: "mailpit" },
  { key: "mail.smtp_port", type: InstanceSetting.type.INT, secret: false, is_set: false, source: InstanceSetting.source.ENV, value: 1025 },
  { key: "mail.smtp_user", type: InstanceSetting.type.STRING, secret: false, is_set: false, source: InstanceSetting.source.DEFAULT, value: "" },
  { key: "mail.smtp_password", type: InstanceSetting.type.STRING, secret: true, is_set: false, source: InstanceSetting.source.DEFAULT },
  { key: "mail.smtp_secure", type: InstanceSetting.type.BOOL, secret: false, is_set: false, source: InstanceSetting.source.DEFAULT, value: false },
  { key: "mail.resend_api_key", type: InstanceSetting.type.STRING, secret: true, is_set: false, source: InstanceSetting.source.DEFAULT },
  { key: "ratelimit.user_per_minute", type: InstanceSetting.type.INT, secret: false, is_set: false, source: InstanceSetting.source.DEFAULT, value: 240 },
  { key: "ratelimit.api_key_per_minute", type: InstanceSetting.type.INT, secret: false, is_set: false, source: InstanceSetting.source.DEFAULT, value: 600 },
];

const demoRybbitSites = [
  { site_id: "ryb-site-1", name: "Marketing site", domain: "acme.dev" },
  { site_id: "ryb-site-2", name: "Docs", domain: "docs.acme.dev" },
];

let demoIntegrations: Integration[] = [
  {
    id: "demo-int-1",
    project_id: "proj-1",
    type: Integration.type.RYBBIT,
    name: "rybbit-prod",
    base_url: "https://analytics.acme.dev",
    site_id: "ryb-site-1",
    status: Integration.status.OK,
    last_health_at: new Date(Date.now() - 5 * 60_000).toISOString(),
    has_credentials: true,
    created_at: ago(14),
  },
];

let demoWebhooks: Webhook[] = [
  {
    id: "demo-hook-1",
    project_id: "proj-1",
    url: "https://hooks.acme.dev/grille/issues",
    events: ["issue.created", "alert.fired"],
    enabled: true,
    has_secret: true,
    created_at: ago(9),
  },
];

let demoDeliveries: WebhookDelivery[] = [
  {
    id: "demo-del-1",
    webhook_id: "demo-hook-1",
    event_type: "issue.created",
    payload: { event: "issue.created", data: { fingerprint: "9f2a1c", message: "TypeError: x is undefined" } },
    status: WebhookDelivery.status.DELIVERED,
    attempts: 1,
    last_status_code: 200,
    delivered_at: hoursAgo(2),
    created_at: hoursAgo(2),
  },
  {
    id: "demo-del-2",
    webhook_id: "demo-hook-1",
    event_type: "deploy.marker",
    payload: { event: "deploy.marker", data: { version: "0.8.5", environment: "production" } },
    status: WebhookDelivery.status.FAILED,
    attempts: 3,
    last_status_code: 503,
    last_error: "endpoint returned 503",
    created_at: hoursAgo(26),
  },
];

let demoJobs: ScheduledJob[] = [
  {
    id: "demo-job-1",
    project_id: "proj-1",
    name: "nightly-rollup",
    schedule: "0 3 * * *",
    url: "https://api.example.com/jobs/rollup",
    payload: { task: "rollup", window: "24h" },
    enabled: true,
    has_secret: true,
    last_run_at: hoursAgo(7),
    last_status: ScheduledJob.last_status.SUCCESS,
    next_run_at: new Date(Date.now() + 17 * hour).toISOString(),
    created_at: ago(14),
  },
  {
    id: "demo-job-2",
    project_id: "proj-1",
    name: "healthcheck-ping",
    schedule: "@every 15m",
    url: "https://status.example.com/ping",
    payload: {},
    enabled: true,
    has_secret: false,
    last_run_at: hoursAgo(0.4),
    last_status: ScheduledJob.last_status.FAILED,
    created_at: ago(30),
  },
];

const demoJobRuns: Record<string, ScheduledJobRun[]> = {
  "demo-job-1": [
    {
      id: "demo-run-1",
      job_id: "demo-job-1",
      status: ScheduledJobRun.status.SUCCESS,
      triggered_by: ScheduledJobRun.triggered_by.SCHEDULE,
      status_code: 200,
      duration_ms: 214,
      started_at: hoursAgo(7),
      finished_at: new Date(Date.now() - 7 * hour + 214).toISOString(),
    },
    {
      id: "demo-run-2",
      job_id: "demo-job-1",
      status: ScheduledJobRun.status.FAILED,
      triggered_by: ScheduledJobRun.triggered_by.MANUAL,
      status_code: 500,
      error: "endpoint returned 500",
      duration_ms: 1024,
      started_at: hoursAgo(31),
      finished_at: new Date(Date.now() - 31 * hour + 1024).toISOString(),
    },
  ],
  "demo-job-2": [
    {
      id: "demo-run-3",
      job_id: "demo-job-2",
      status: ScheduledJobRun.status.FAILED,
      triggered_by: ScheduledJobRun.triggered_by.SCHEDULE,
      error: "connection refused",
      duration_ms: 12,
      started_at: hoursAgo(0.4),
      finished_at: new Date(Date.now() - 0.4 * hour + 12).toISOString(),
    },
  ],
};

const pushAudit = (action: string, resourceType: string, resourceId: string, metadata: Record<string, unknown> = {}) => {
  auditLogs = [
    {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      created_at: new Date().toISOString(),
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      request_id: `req-demo-${Math.random().toString(36).slice(2, 8)}`,
      actor_type: AuditLog.actor_type.USER,
      actor_name: "Demo User",
      metadata,
    },
    ...auditLogs,
  ];
};

function stripSecret(item: ProjectSecret & { value: string }): ProjectSecret {
  return {
    id: item.id,
    name: item.name,
    url: item.url,
    notes: item.notes,
    created_at: item.created_at,
    updated_at: item.updated_at,
  };
}

function stripLogin(item: ProjectLogin & { password: string }): ProjectLogin {
  return {
    id: item.id,
    app: item.app,
    username: item.username,
    origin: item.origin,
    notes: item.notes,
    created_at: item.created_at,
    updated_at: item.updated_at,
  };
}

function stripFunction(item: GrilleFunction & { code: string }): GrilleFunction {
  return {
    id: item.id,
    name: item.name,
    runtime: item.runtime,
    enabled: item.enabled,
    event_pattern: item.event_pattern,
    created_at: item.created_at,
    updated_at: item.updated_at,
  };
}

/* ------------------------------------------------------------------ */
/* demo service - matches @grille/api-client static method signatures  */
/* ------------------------------------------------------------------ */

class DemoService {
  private delay(ms = 90) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async getMe(): Promise<MeResponse> {
    await this.delay(60);
    return { user: demoSession.user, organizations: organizations.map((o) => ({ ...o, projects: [...o.projects] })) };
  }

  async getProjectOverview(args?: { projectId?: string }): Promise<ProjectOverview> {
    await this.delay();
    const org = organizations[0];
    const project = org?.projects.find((p) => p.id === args?.projectId) ?? org?.projects[0];
    const recentCutoff = Date.now() - day;
    return {
      project_id: project?.id ?? "proj-1",
      organization_id: org?.id ?? "org-1",
      project_slug: project?.slug ?? "production-api",
      project_name: project?.name ?? "Production API",
      member_count: projectMembers.length,
      active_api_key_count: apiKeys.filter((k) => !k.revoked_at).length,
      bucket_count: buckets.length,
      object_count: objects.length,
      object_bytes_total: objects.reduce((sum, o) => sum + o.size_bytes, 0),
      pending_invitation_count: invitations.filter((i) => i.status === OrganizationInvitation.status.PENDING).length,
      audit_events_24h: auditLogs.filter((l) => Date.parse(l.created_at) >= recentCutoff).length,
      last_audit_at: auditLogs[0]?.created_at ?? null,
      integration_count: demoIntegrations.length,
      webhook_count: demoWebhooks.filter((w) => w.enabled).length,
    };
  }

  async listOrganizationMembers() {
    await this.delay();
    return { items: orgMembers.map((m) => ({ ...m })) };
  }

  async listOrganizationInvitations() {
    await this.delay();
    return { items: invitations.map((i) => ({ ...i })) };
  }

  async listProjectMembers() {
    await this.delay();
    return { items: projectMembers.map((m) => ({ ...m })) };
  }

  async listApiKeys() {
    await this.delay();
    return { items: apiKeys.map((k) => ({ ...k })) };
  }

  async listBuckets() {
    await this.delay();
    return { items: buckets.map((b) => ({ ...b })) };
  }

  async listProjects(args?: { organizationId?: string; q?: string }): Promise<{ items: Project[] }> {
    await this.delay(60);
    const org = organizations.find((o) => o.id === args?.organizationId) ?? organizations[0];
    if (!org) return { items: [] };
    const needle = args?.q?.trim().toLowerCase() ?? "";
    const items = org.projects
      .filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.slug.toLowerCase().includes(needle))
      .map((p) => {
        const retention = projectRetention[p.id] ?? { events: 90, audit: 90, webhook: 90 };
        return {
          id: p.id,
          organization_id: org.id,
          slug: p.slug,
          name: p.name,
          description: p.description ?? null,
          membership_role: p.membershipRole ?? null,
          retention_events_days: retention.events,
          retention_audit_days: retention.audit,
          retention_webhook_days: retention.webhook,
        };
      });
    return { items };
  }

  async listAuthUsers() {
    await this.delay();
    return authUsers.map((u) => ({ ...u }));
  }

  async listInstanceSettings() {
    await this.delay();
    return { settings: demoInstanceSettings.map((s) => ({ ...s })) };
  }

  async updateInstanceSetting(args: { key: string; requestBody: { value?: unknown } }): Promise<InstanceSetting> {
    await this.delay();
    const row = demoInstanceSettings.find((s) => s.key === args.key);
    if (!row) throw new Error(`Unknown setting ${args.key}`);
    row.is_set = true;
    row.source = InstanceSetting.source.APP;
    if (!row.secret) row.value = args.requestBody.value;
    pushAudit("instance_setting.updated", "setting", row.key, { name: row.key });
    return { ...row };
  }

  async deleteInstanceSetting(args: { key: string }) {
    await this.delay();
    const row = demoInstanceSettings.find((s) => s.key === args.key);
    if (row) {
      row.is_set = false;
      row.source = InstanceSetting.source.DEFAULT;
      if (row.type === InstanceSetting.type.BOOL) row.value = false;
      else if (row.type === InstanceSetting.type.INT) row.value = row.key.includes("user") ? 240 : 600;
      else if (!row.secret) row.value = "";
    }
    return {};
  }

  async listCollections() {
    await this.delay();
    return { items: collections.map((c) => ({ ...c })) };
  }

  async listDocuments(args?: { collectionId?: string; filter?: string; order?: string; limit?: number; offset?: number }) {
    await this.delay();
    const scoped = args?.collectionId ? documents.filter((doc) => doc.collection_id === args.collectionId) : documents;
    const result = queryDocuments(scoped, args?.filter ?? "", args?.order ?? "");
    if ("error" in result) throw new Error(result.error);
    const limit = args?.limit ?? 50;
    const offset = args?.offset ?? 0;
    const page = result.items.slice(offset, offset + limit);
    return {
      items: page.map((d) => ({ ...d, data: { ...d.data } })),
      total: result.items.length,
      limit,
      offset,
      has_more: offset + page.length < result.items.length,
    };
  }

  async listBucketObjects(args?: { bucketId?: string; q?: string; limit?: number; offset?: number }): Promise<BucketObjectListResponse> {
    await this.delay();
    const needle = args?.q?.trim().toLowerCase() ?? "";
    const filtered = objects.filter(
      (o) =>
        (!args?.bucketId || o.bucket_id === args.bucketId) &&
        (!needle || o.object_key.toLowerCase().includes(needle) || o.content_type.toLowerCase().includes(needle)),
    );
    const limit = args?.limit ?? 25;
    const offset = args?.offset ?? 0;
    const items = filtered.slice(offset, offset + limit);
    return {
      items: items.map((o) => ({ ...o })),
      total: filtered.length,
      limit,
      offset,
      has_more: offset + items.length < filtered.length,
    };
  }

  async listAuditLogs(args?: { q?: string; action?: string; actorType?: string; limit?: number; offset?: number }) {
    await this.delay();
    const needle = args?.q?.trim().toLowerCase() ?? "";
    const filtered = auditLogs.filter((l) => {
      if (args?.action && l.action !== args.action) return false;
      if (args?.actorType && l.actor_type !== args.actorType) return false;
      if (needle) {
        const hay = `${l.action} ${l.resource_type} ${l.resource_id} ${l.request_id} ${l.actor_name}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
    const limit = args?.limit ?? 50;
    const offset = args?.offset ?? 0;
    const items = filtered.slice(offset, offset + limit);
    return {
      items: items.map((l) => ({ ...l })),
      total: filtered.length,
      limit,
      offset,
      has_more: offset + items.length < filtered.length,
    };
  }

  async downloadBucketObject(args?: { objectKey?: string }) {
    await this.delay();
    const key = args?.objectKey ?? "demo-file";
    const found = objects.find((o) => o.object_key === key);
    if (found?.content_type === "image/svg+xml" || found?.content_type.startsWith("image/")) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" fill="#0e231e"/><path d="M128 60h46l18 18v46h-64zm45 19v13h-13v13h-26v13h26v-13h13V92h13V79z" fill="#ffd76a" fill-rule="evenodd"/><text x="160" y="162" text-anchor="middle" fill="#a6c6b6" font-family="monospace" font-size="12">${key.slice(0, 32)}</text></svg>`;
      return new Blob([svg], { type: "image/svg+xml" });
    }
    if (found?.content_type.includes("json")) {
      return new Blob([JSON.stringify({ object: key, env: "demo", sealed: false, updated_at: found.created_at }, null, 2)], {
        type: "application/json",
      });
    }
    return new Blob([`# ${key}\n\nPreview content served by Grille demo mode.\n`], { type: "text/markdown" });
  }

  async presignBucketObject(args: { bucketId: string; requestBody: { key: string; op?: string; ttl_seconds?: number } }): Promise<PresignedURL> {
    await this.delay();
    const ttl = args.requestBody.ttl_seconds ?? 900;
    const method = args.requestBody.op === "upload" ? PresignedURL.method.PUT : PresignedURL.method.GET;
    return {
      url: `${window.location.origin}/demo-s3/${encodeURIComponent(args.bucketId)}/${encodeURIComponent(args.requestBody.key)}?X-Amz-Expires=${ttl}&X-Amz-Signature=demo`,
      method,
      expires_at: new Date(Date.now() + ttl * 1000).toISOString(),
    };
  }

  /* ---------------- auth user admin ---------------- */

  async setAuthUserRole(id: string, role: string) {
    await this.delay();
    const user = authUsers.find((u) => u.id === id);
    if (user) user.role = role;
    return user;
  }

  async setAuthUserBanned(id: string, banned: boolean) {
    await this.delay();
    const user = authUsers.find((u) => u.id === id);
    if (user) user.banned = banned;
    return user;
  }

  async removeAuthUser(id: string) {
    await this.delay();
    authUsers = authUsers.filter((u) => u.id !== id);
    return {};
  }

  /* ---------------- organizations & projects ---------------- */

  async createProject(data: { organizationId?: string; requestBody?: { name?: string; slug?: string; description?: string | null } }) {
    await this.delay();
    const org = organizations.find((o) => o.id === data.organizationId) ?? organizations[0];
    const id = `proj-${Date.now()}`;
    const project = {
      id,
      name: data.requestBody?.name ?? "New project",
      slug: data.requestBody?.slug ?? "new-project",
      description: data.requestBody?.description ?? null,
      membershipRole: "admin",
    };
    org.projects.push(project);
    projectRetention[id] = { events: 90, audit: 90, webhook: 90 };
    pushAudit("project.created", "project", id, { name: project.name });
    return { ...project, organization_id: org.id, membership_role: "admin", retention_events_days: 90, retention_audit_days: 90, retention_webhook_days: 90 };
  }

  async updateProject(data: {
    projectId?: string;
    requestBody?: {
      name?: string;
      slug?: string;
      description?: string | null;
      retention_events_days?: number;
      retention_audit_days?: number;
      retention_webhook_days?: number;
    };
  }) {
    await this.delay();
    for (const org of organizations) {
      const project = org.projects.find((p) => p.id === data.projectId);
      if (project) {
        if (data.requestBody?.name) project.name = data.requestBody.name;
        if (data.requestBody?.slug) project.slug = data.requestBody.slug;
        if (data.requestBody?.description !== undefined) project.description = data.requestBody.description;
        const current = projectRetention[project.id] ?? { events: 90, audit: 90, webhook: 90 };
        projectRetention[project.id] = {
          events: data.requestBody?.retention_events_days ?? current.events,
          audit: data.requestBody?.retention_audit_days ?? current.audit,
          webhook: data.requestBody?.retention_webhook_days ?? current.webhook,
        };
        pushAudit("project.updated", "project", project.id, { name: project.name });
        return project;
      }
    }
    throw new Error("Project not found");
  }

  async deleteProject(data: { projectId?: string }) {
    await this.delay();
    for (const org of organizations) {
      const idx = org.projects.findIndex((p) => p.id === data.projectId);
      if (idx >= 0) {
        const [removed] = org.projects.splice(idx, 1);
        pushAudit("project.deleted", "project", removed.id, { name: removed.name });
        return {};
      }
    }
    return {};
  }

  async createOrganization(data: { requestBody?: { name?: string; slug?: string } }) {
    await this.delay();
    const org: OrganizationSummary = {
      id: `org-${Date.now()}`,
      name: data.requestBody?.name ?? "New organization",
      slug: data.requestBody?.slug ?? "new-org",
      membershipRole: "owner",
      projects: [],
    };
    organizations.push(org);
    pushAudit("organization.created", "organization", org.id, { name: org.name });
    return { ...org, role: "owner" };
  }

  async updateOrganization(data: { organizationId?: string; requestBody?: { name?: string; slug?: string } }) {
    await this.delay();
    const org = organizations.find((o) => o.id === data.organizationId) ?? organizations[0];
    if (org) {
      if (data.requestBody?.name) org.name = data.requestBody.name;
      if (data.requestBody?.slug) org.slug = data.requestBody.slug;
      pushAudit("organization.updated", "organization", org.id, { name: org.name });
    }
    return {};
  }

  async deleteOrganization(data: { organizationId?: string }) {
    await this.delay();
    organizations = organizations.filter((o) => o.id !== data.organizationId);
    return {};
  }

  /* ---------------- members, invitations & email log ---------------- */

  async createInvitation(data: { requestBody?: { email?: string; orgRole?: OrganizationInvitation["org_role"]; projectId?: string | null; projectRole?: string | null } }) {
    await this.delay();
    const project = organizations[0]?.projects.find((p) => p.id === data.requestBody?.projectId);
    const inv: OrganizationInvitation = {
      id: `inv-${Date.now()}`,
      organization_id: organizations[0].id,
      email: data.requestBody?.email ?? "invitee@example.com",
      org_role: data.requestBody?.orgRole ?? OrganizationInvitation.org_role.MEMBER,
      project_id: data.requestBody?.projectId ?? null,
      project_name: project?.name ?? null,
      project_role: (data.requestBody?.projectRole as OrganizationInvitation["project_role"]) ?? null,
      status: OrganizationInvitation.status.PENDING,
      expires_at: inDays(7),
      created_at: new Date().toISOString(),
      invited_by_user_id: "demo-user-1",
      accepted_at: null,
    };
    invitations = [inv, ...invitations];
    demoEmailLog = [
      {
        id: `eml-${Date.now()}`,
        template: "invitation",
        to_email: inv.email,
        subject: `You have been invited to ${organizations[0].name} on Grille`,
        status: EmailLogEntry.status.SENT,
        created_at: new Date().toISOString(),
      },
      ...demoEmailLog,
    ];
    pushAudit("invitation.created", "invitation", inv.id, { email: inv.email });
    return { ...inv, expiresAt: inv.expires_at };
  }

  async revokeInvitation(data: { invitationId?: string }) {
    await this.delay();
    invitations = invitations.map((i) =>
      i.id === data.invitationId ? { ...i, status: OrganizationInvitation.status.EXPIRED } : i,
    );
    pushAudit("invitation.revoked", "invitation", data.invitationId ?? "");
    return {};
  }

  async acceptInvitation() {
    await this.delay();
    return {};
  }

  async listEmailLog(args?: { limit?: number }) {
    await this.delay();
    return { items: demoEmailLog.slice(0, args?.limit ?? 25).map((e) => ({ ...e })) };
  }

  async updateOrganizationMemberRole(data: { userId?: string; requestBody?: { role?: OrganizationMember["role"] } }) {
    await this.delay();
    orgMembers = orgMembers.map((m) =>
      m.user_id === data.userId ? { ...m, role: data.requestBody?.role ?? m.role } : m,
    );
    pushAudit("organization.member.role_updated", "member", data.userId ?? "");
    return orgMembers.find((m) => m.user_id === data.userId);
  }

  async removeOrganizationMember(data: { userId?: string }) {
    await this.delay();
    orgMembers = orgMembers.filter((m) => m.user_id !== data.userId);
    pushAudit("organization.member.removed", "member", data.userId ?? "");
    return {};
  }

  async updateProjectMemberRole(data: { userId?: string; requestBody?: { role?: ProjectMember["role"] } }) {
    await this.delay();
    projectMembers = projectMembers.map((m) =>
      m.user_id === data.userId ? { ...m, role: data.requestBody?.role ?? m.role } : m,
    );
    pushAudit("project.member.role_updated", "member", data.userId ?? "");
    return projectMembers.find((m) => m.user_id === data.userId);
  }

  async removeProjectMember(data: { userId?: string }) {
    await this.delay();
    projectMembers = projectMembers.filter((m) => m.user_id !== data.userId);
    pushAudit("project.member.removed", "member", data.userId ?? "");
    return {};
  }

  /* ---------------- api keys ---------------- */

  async createApiKey(data: { requestBody?: { name?: string; scopes?: ("ingest" | "read" | "write" | "admin")[] } }) {
    await this.delay();
    const prefix = `prm_${Math.random().toString(16).slice(2, 8)}`;
    const scopes: ("ingest" | "read" | "write" | "admin")[] = data.requestBody?.scopes?.length ? data.requestBody.scopes : ["admin"];
    const key: ApiKey = {
      id: `key-${Date.now()}`,
      project_id: "proj-1",
      name: data.requestBody?.name ?? "New key",
      prefix,
      scopes,
      last_used_at: null,
      revoked_at: null,
    };
    apiKeys = [key, ...apiKeys];
    pushAudit("api_key.created", "api_key", key.id, { name: key.name });
    return { ...key, secret: `${prefix}_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}` };
  }

  async revokeApiKey(data: { apiKeyId?: string }) {
    await this.delay();
    const target = apiKeys.find((k) => k.id === data.apiKeyId);
    apiKeys = apiKeys.map((k) =>
      k.id === data.apiKeyId ? { ...k, revoked_at: new Date().toISOString() } : k,
    );
    pushAudit("api_key.revoked", "api_key", data.apiKeyId ?? "", { name: target?.name });
    return {};
  }

  /* ---------------- vault secrets & logins ---------------- */

  async listProjectSecrets() {
    await this.delay();
    return { items: demoSecrets.map(stripSecret) };
  }

  async setProjectSecret(data: { name: string; requestBody: { value: string; url?: string; notes?: string } }) {
    await this.delay();
    const now = new Date().toISOString();
    const existing = demoSecrets.find((s) => s.name === data.name);
    if (existing) {
      existing.value = data.requestBody.value;
      existing.url = data.requestBody.url ?? "";
      existing.notes = data.requestBody.notes ?? "";
      existing.updated_at = now;
      pushAudit("secret.set", "secret", existing.name, { name: existing.name });
      return stripSecret(existing);
    }
    const created = {
      id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: data.name,
      value: data.requestBody.value,
      url: data.requestBody.url ?? "",
      notes: data.requestBody.notes ?? "",
      created_at: now,
      updated_at: now,
    };
    demoSecrets = [created, ...demoSecrets];
    pushAudit("secret.set", "secret", created.name, { name: created.name });
    return stripSecret(created);
  }

  async revealProjectSecret(data: { name: string }) {
    await this.delay();
    const found = demoSecrets.find((s) => s.name === data.name);
    if (!found) throw new Error(`Secret ${data.name} not found`);
    pushAudit("secret.revealed", "secret", found.name, { name: found.name });
    return { name: found.name, value: found.value };
  }

  async deleteProjectSecret(data: { name: string }) {
    await this.delay();
    demoSecrets = demoSecrets.filter((s) => s.name !== data.name);
    pushAudit("secret.deleted", "secret", data.name, { name: data.name });
    return {};
  }

  async listProjectLogins() {
    await this.delay();
    return { items: demoLogins.map(stripLogin) };
  }

  async setProjectLogin(data: { app: string; requestBody: { username: string; password: string; origin?: string; notes?: string } }) {
    await this.delay();
    const now = new Date().toISOString();
    const existing = demoLogins.find((l) => l.app === data.app);
    if (existing) {
      existing.username = data.requestBody.username;
      existing.password = data.requestBody.password;
      existing.origin = data.requestBody.origin ?? "";
      existing.notes = data.requestBody.notes ?? "";
      existing.updated_at = now;
      pushAudit("login.set", "login", existing.app, { app: existing.app });
      return stripLogin(existing);
    }
    const created = {
      id: `lgn-${Date.now()}`,
      app: data.app,
      username: data.requestBody.username,
      password: data.requestBody.password,
      origin: data.requestBody.origin ?? "",
      notes: data.requestBody.notes ?? "",
      created_at: now,
      updated_at: now,
    };
    demoLogins = [created, ...demoLogins];
    pushAudit("login.set", "login", created.app, { app: created.app });
    return stripLogin(created);
  }

  async revealProjectLogin(data: { app: string }) {
    await this.delay();
    const found = demoLogins.find((l) => l.app === data.app);
    if (!found) throw new Error(`Login for ${data.app} not found`);
    pushAudit("login.revealed", "login", found.app, { app: found.app });
    return { app: found.app, username: found.username, password: found.password, origin: found.origin };
  }

  async deleteProjectLogin(data: { app: string }) {
    await this.delay();
    demoLogins = demoLogins.filter((l) => l.app !== data.app);
    pushAudit("login.deleted", "login", data.app, { app: data.app });
    return {};
  }

  /* ---------------- storage ---------------- */

  async createBucket(data: { requestBody?: { name?: string; slug?: string; visibility?: string } }) {
    await this.delay();
    const bucket: Bucket = {
      id: `bucket-${Date.now()}`,
      project_id: "proj-1",
      name: data.requestBody?.name ?? "New bucket",
      slug: data.requestBody?.slug ?? "new-bucket",
      visibility: data.requestBody?.visibility ?? "private",
    };
    buckets = [...buckets, bucket];
    pushAudit("bucket.created", "bucket", bucket.id, { slug: bucket.slug });
    return bucket;
  }

  async updateBucket(data: { bucketId?: string; requestBody?: Partial<Bucket> }) {
    await this.delay();
    buckets = buckets.map((b) => (b.id === data.bucketId ? { ...b, ...data.requestBody } : b));
    pushAudit("bucket.updated", "bucket", data.bucketId ?? "");
    return buckets.find((b) => b.id === data.bucketId);
  }

  async deleteBucket(data: { bucketId?: string }) {
    await this.delay();
    buckets = buckets.filter((b) => b.id !== data.bucketId);
    objects = objects.filter((o) => o.bucket_id !== data.bucketId);
    pushAudit("bucket.deleted", "bucket", data.bucketId ?? "");
    return {};
  }

  async uploadBucketObject(data: { bucketId?: string; formData?: { objectKey?: string; file?: File } }) {
    await this.delay();
    const object: BucketObject = {
      id: `obj-${Date.now()}`,
      bucket_id: data.bucketId ?? buckets[0].id,
      object_key: data.formData?.objectKey ?? data.formData?.file?.name ?? "file",
      content_type: data.formData?.file?.type || "application/octet-stream",
      size_bytes: data.formData?.file?.size ?? 0,
      checksum_sha256: Math.random().toString(16).slice(2, 10),
      created_at: new Date().toISOString(),
    };
    objects = [object, ...objects];
    pushAudit("object.uploaded", "object", object.object_key, { size_bytes: object.size_bytes });
    return object;
  }

  async updateBucketObject(data: { bucketId?: string; objectKey?: string; requestBody?: { newObjectKey?: string; destinationBucketId?: string | null } }) {
    await this.delay();
    objects = objects.map((o) =>
      o.object_key === data.objectKey && (!data.bucketId || o.bucket_id === data.bucketId)
        ? {
            ...o,
            object_key: data.requestBody?.newObjectKey ?? o.object_key,
            bucket_id: data.requestBody?.destinationBucketId ?? o.bucket_id,
          }
        : o,
    );
    pushAudit("object.updated", "object", data.requestBody?.newObjectKey ?? data.objectKey ?? "");
    return {};
  }

  async copyBucketObject(data: { bucketId?: string; requestBody?: { objectKey?: string; newObjectKey?: string; destinationBucketId?: string | null } }) {
    await this.delay();
    const source = objects.find((o) => o.object_key === data.requestBody?.objectKey && (!data.bucketId || o.bucket_id === data.bucketId));
    if (source) {
      const copied: BucketObject = {
        ...source,
        id: `obj-${Date.now()}`,
        bucket_id: data.requestBody?.destinationBucketId ?? source.bucket_id,
        object_key: data.requestBody?.newObjectKey ?? `${source.object_key}.copy`,
        created_at: new Date().toISOString(),
      };
      objects = [copied, ...objects];
      pushAudit("object.copied", "object", copied.object_key);
      return copied;
    }
    throw new Error("Source object not found");
  }

  async deleteBucketObject(data: { bucketId?: string; objectKey?: string }) {
    await this.delay();
    objects = objects.filter((o) => !(o.object_key === data.objectKey && (!data.bucketId || o.bucket_id === data.bucketId)));
    pushAudit("object.deleted", "object", data.objectKey ?? "");
    return {};
  }

  /* ---------------- collections & documents ---------------- */

  async createCollection(data: { requestBody?: { name?: string; slug?: string; description?: string | null; schema?: Record<string, unknown> } }) {
    await this.delay();
    const collection: Collection = {
      id: `col-${Date.now()}`,
      project_id: "proj-1",
      name: data.requestBody?.name ?? "New collection",
      slug: data.requestBody?.slug ?? "new-collection",
      description: data.requestBody?.description ?? null,
      schema: data.requestBody?.schema ?? {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    collections = [...collections, collection];
    pushAudit("collection.created", "collection", collection.id, { slug: collection.slug });
    return collection;
  }

  async updateCollection(data: { collectionId?: string; requestBody?: { name?: string; slug?: string; description?: string | null; schema?: Record<string, unknown> } }) {
    await this.delay();
    const target = collections.find((c) => c.id === data.collectionId);
    if (!target) throw new Error("Collection not found");
    if (data.requestBody?.name !== undefined) target.name = data.requestBody.name;
    if (data.requestBody?.slug !== undefined) target.slug = data.requestBody.slug;
    if (data.requestBody?.description !== undefined) target.description = data.requestBody.description;
    if (data.requestBody?.schema !== undefined) target.schema = data.requestBody.schema;
    target.updated_at = new Date().toISOString();
    pushAudit("collection.updated", "collection", target.id, { slug: target.slug });
    return { ...target };
  }

  async deleteCollection(data: { collectionId?: string }) {
    await this.delay();
    collections = collections.filter((c) => c.id !== data.collectionId);
    documents = documents.filter((d) => d.collection_id !== data.collectionId);
    pushAudit("collection.deleted", "collection", data.collectionId ?? "");
    return {};
  }

  async createDocument(data: { collectionId?: string; requestBody?: { data?: Record<string, unknown> } }) {
    await this.delay();
    const doc: Document = {
      id: `doc-${Date.now()}`,
      collection_id: data.collectionId ?? collections[0]?.id ?? "",
      data: data.requestBody?.data ?? {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    documents = [doc, ...documents];
    pushAudit("document.created", "document", doc.id);
    return doc;
  }

  async updateDocument(data: { documentId?: string; requestBody?: { data?: Record<string, unknown> } }) {
    await this.delay();
    documents = documents.map((d) =>
      d.id === data.documentId
        ? { ...d, data: data.requestBody?.data ?? d.data, updated_at: new Date().toISOString() }
        : d,
    );
    pushAudit("document.updated", "document", data.documentId ?? "");
    return documents.find((d) => d.id === data.documentId);
  }

  async deleteDocument(data: { documentId?: string }) {
    await this.delay();
    documents = documents.filter((d) => d.id !== data.documentId);
    pushAudit("document.deleted", "document", data.documentId ?? "");
    return {};
  }

  async bootstrapPlatform() {
    await this.delay();
    return {};
  }

  /* ---------------- databases (DBX) ---------------- */

  async getDbxStatus() {
    await this.delay(50);
    return { available: true, command: "dbx-mcp" };
  }

  async listDbConnections() {
    await this.delay();
    return { items: dbConnections.map((c) => ({ ...c })) };
  }

  async createDbConnection(data: { requestBody?: { name?: string; db_type?: string; host?: string; port?: number; database?: string; username?: string; password?: string; ssl?: boolean } }) {
    await this.delay();
    const req = data.requestBody ?? {};
    const conn: DBConnection = {
      id: `dbc-${Date.now()}`,
      project_id: "proj-1",
      name: req.name ?? "connection",
      db_type: req.db_type ?? "postgres",
      host: req.host ?? "",
      port: req.port ?? null,
      database: req.database ?? "",
      username: req.username ?? "",
      ssl: req.ssl ?? null,
      is_managed: false,
      has_password: !!req.password,
    };
    dbConnections = [...dbConnections, conn];
    pushAudit("db_connection.created", "db_connection", conn.id, { name: conn.name });
    return conn;
  }

  async deleteDbConnection(data: { connectionId?: string }) {
    await this.delay();
    dbConnections = dbConnections.filter((c) => c.id !== data.connectionId);
    pushAudit("db_connection.deleted", "db_connection", data.connectionId ?? "");
    return {};
  }

  async testDbConnection() {
    await this.delay();
    return { ok: true };
  }

  async listDbDatabases() {
    await this.delay();
    return { databases: ["grille", "postgres"] };
  }

  async listDbTables() {
    await this.delay();
    return {
      tables: demoTables.map((t) => ({ name: t, kind: "BASE TABLE" })),
    };
  }

  async describeDbTable(data: { table?: string }) {
    await this.delay();
    return {
      table: {
        columns: ["Column", "Type", "Nullable", "Key"],
        rows: demoColumns[data.table ?? ""] ?? [
          ["id", "uuid", "NO", "PK"],
          ["created_at", "timestamptz", "NO", ""],
        ],
      },
    };
  }

  async listDbForeignKeys() {
    await this.delay();
    return {
      edges: [
        { schema: "core", table: "projects", column: "organization_id", ref_schema: "core", ref_table: "organizations", ref_column: "id" },
        { schema: "core", table: "api_keys", column: "project_id", ref_schema: "core", ref_table: "projects", ref_column: "id" },
        { schema: "core", table: "audit_logs", column: "project_id", ref_schema: "core", ref_table: "projects", ref_column: "id" },
        { schema: "core", table: "audit_logs", column: "organization_id", ref_schema: "core", ref_table: "organizations", ref_column: "id" },
        { schema: "core", table: "bucket_objects", column: "bucket_id", ref_schema: "core", ref_table: "buckets", ref_column: "id" },
        { schema: "core", table: "documents", column: "collection_id", ref_schema: "core", ref_table: "collections", ref_column: "id" },
      ],
    };
  }

  async getDbSchemaContext() {
    await this.delay();
    return { context: "## users\nType: BASE TABLE\n- id uuid NOT NULL PK\n- email text NOT NULL\n\n## projects\nType: BASE TABLE\n- id uuid NOT NULL PK\n- organization_id uuid NOT NULL FK" };
  }

  async executeDbQuery() {
    await this.delay();
    return {
      table: {
        columns: ["id", "email", "created_at"],
        rows: [
          ["a4f3b8c1", "demo@grille.dev", "2026-01-01 00:00:00"],
          ["b8c19e22", "alice@example.com", "2026-01-02 00:00:00"],
        ],
        note: "2 rows in 4 ms (demo)",
      },
    };
  }

  async executeDbRedisCommand(data: { requestBody?: { command?: string } }) {
    await this.delay();
    const cmd = (data.requestBody?.command ?? "").trim().toUpperCase();
    if (cmd === "PING") return { output: "PONG" };
    if (cmd.startsWith("INFO")) return { output: "redis_version:7.2.0\ndb0:keys=42,expires=12" };
    return { output: "OK" };
  }

  async transferDbRows(data: { connectionId: string; requestBody: { target_connection_id: string; target_table?: string; key_pattern?: string } }): Promise<DBTransferResponse> {
    await this.delay();
    const source = dbConnections.find((c) => c.id === data.connectionId)?.name ?? data.connectionId;
    const target = dbConnections.find((c) => c.id === data.requestBody.target_connection_id)?.name ?? data.requestBody.target_connection_id;
    pushAudit("db_connection.transferred", "db_connection", data.connectionId, { name: `${source} -> ${target}` });
    return {
      transferred: 2,
      truncated: false,
      source,
      target: data.requestBody.target_table || data.requestBody.key_pattern || target,
    };
  }

  /* ---------------- functions ---------------- */

  async listFunctions() {
    await this.delay();
    return { items: demoFunctions.map(stripFunction) };
  }

  async getFunction(args: { functionId: string }): Promise<FunctionDetailResponse> {
    await this.delay();
    const fn = demoFunctions.find((f) => f.id === args.functionId);
    if (!fn) throw new Error("Function not found");
    return { function: stripFunction(fn), code: fn.code };
  }

  async createFunction(args: { requestBody: { name: string; runtime: GrilleFunction.runtime; code: string; event_pattern?: string } }) {
    await this.delay();
    const now = new Date().toISOString();
    const fn = {
      id: `fn-${Date.now()}`,
      name: args.requestBody.name,
      runtime: args.requestBody.runtime,
      enabled: true,
      event_pattern: args.requestBody.event_pattern ?? "",
      code: args.requestBody.code,
      created_at: now,
      updated_at: now,
    };
    demoFunctions = [fn, ...demoFunctions];
    demoFunctionRuns[fn.id] = [];
    pushAudit("function.created", "function", fn.id, { name: fn.name });
    return stripFunction(fn);
  }

  async updateFunction(args: { functionId: string; requestBody: { code?: string; enabled?: boolean; event_pattern?: string } }) {
    await this.delay();
    const fn = demoFunctions.find((f) => f.id === args.functionId);
    if (!fn) throw new Error("Function not found");
    if (args.requestBody.code !== undefined) fn.code = args.requestBody.code;
    if (args.requestBody.enabled !== undefined) fn.enabled = args.requestBody.enabled;
    if (args.requestBody.event_pattern !== undefined) fn.event_pattern = args.requestBody.event_pattern;
    fn.updated_at = new Date().toISOString();
    pushAudit("function.updated", "function", fn.id, { name: fn.name });
    return stripFunction(fn);
  }

  async deleteFunction(args: { functionId: string }) {
    await this.delay();
    const fn = demoFunctions.find((f) => f.id === args.functionId);
    demoFunctions = demoFunctions.filter((f) => f.id !== args.functionId);
    pushAudit("function.deleted", "function", args.functionId, { name: fn?.name });
    return {};
  }

  async invokeFunction(args: { functionId: string; requestBody: { payload?: unknown } }): Promise<FunctionRun> {
    await this.delay();
    const fn = demoFunctions.find((f) => f.id === args.functionId);
    const run: FunctionRun = {
      id: `fnr-${Date.now()}`,
      trigger: FunctionRun.trigger.MANUAL,
      status: FunctionRun.status.SUCCESS,
      exit_code: 0,
      stdout: JSON.stringify({ ok: true, fn: fn?.name ?? args.functionId, received: args.requestBody.payload ?? {} }),
      stderr: "",
      duration_ms: 42 + Math.floor(Math.random() * 80),
      created_at: new Date().toISOString(),
    };
    (demoFunctionRuns[args.functionId] ??= []).unshift(run);
    pushAudit("function.invoked", "function", args.functionId, { name: fn?.name });
    return run;
  }

  async listFunctionRuns(args: { functionId: string; limit?: number }) {
    await this.delay();
    return { items: (demoFunctionRuns[args.functionId] ?? []).slice(0, args.limit ?? 20).map((r) => ({ ...r })) };
  }

  /* ---------------- telemetry ---------------- */

  async ingestTelemetry(data: { requestBody?: { events?: Array<Record<string, unknown>> } }) {
    await this.delay();
    const events = data.requestBody?.events ?? [];
    events.forEach((e) => {
      demoEvents = [
        {
          id: (demoEvents[0]?.id ?? 0) + 1,
          project_id: "proj-1",
          component_id: demoComponents.find((c) => c.name === e.component)?.id ?? null,
          component_name: String(e.component ?? ""),
          type: String(e.type ?? "event"),
          severity: String(e.severity ?? "info"),
          message: String(e.message ?? ""),
          payload: (e.payload as Record<string, unknown>) ?? {},
          fingerprint: String(e.fingerprint ?? ""),
          ts: String(e.ts ?? new Date().toISOString()),
        },
        ...demoEvents,
      ];
    });
    return { accepted: events.length };
  }

  async listTelemetryEvents(data: { type?: string; component?: string; fingerprint?: string; limit?: number }) {
    await this.delay();
    let items = demoEvents;
    if (data.type) items = items.filter((e) => e.type === data.type);
    if (data.component) items = items.filter((e) => e.component_name === data.component);
    if (data.fingerprint) items = items.filter((e) => e.fingerprint === data.fingerprint);
    return { items: items.slice(0, data.limit ?? 100).map((e) => ({ ...e })) };
  }

  async listTelemetryIssues() {
    await this.delay();
    const groups = new Map<string, TelemetryIssue>();
    for (const e of demoEvents.filter((ev) => ev.type === "error" && ev.fingerprint)) {
      const fp = e.fingerprint!;
      const g = groups.get(fp);
      if (g) {
        g.count += 1;
        if (e.ts < g.first_seen) g.first_seen = e.ts;
        if (e.ts > g.last_seen) g.last_seen = e.ts;
      } else {
        groups.set(fp, {
          fingerprint: fp,
          message: e.message,
          component_id: e.component_id,
          component_name: e.component_name,
          count: 1,
          first_seen: e.ts,
          last_seen: e.ts,
          severity: e.severity,
        });
      }
    }
    return { items: [...groups.values()] };
  }

  async listTelemetryComponents() {
    await this.delay();
    return { items: demoComponents.map((c) => ({ ...c })) };
  }

  async deleteTelemetryComponent(data: { componentId?: string }) {
    await this.delay();
    demoComponents = demoComponents.filter((c) => c.id !== data.componentId);
    return {};
  }

  async getTelemetryStats(): Promise<TelemetryStats> {
    await this.delay();
    const now = Date.now();
    const bucket = 900_000;
    const series = Array.from({ length: 16 }, (_, i) => ({
      ts: new Date(now - (15 - i) * bucket).toISOString(),
      counts: {
        error: i === 13 ? 2 : i % 6 === 0 ? 1 : 0,
        event: (i % 4) + 1,
        metric: i * 2 + 4,
        log: (i % 3) + 1,
        heartbeat: 4,
      },
    }));
    return {
      window: 86400,
      bucket_sec: 900,
      series,
      components: demoComponents.map((c) => ({ ...c })),
      errors: demoEvents.filter((e) => e.type === "error").length,
      events: demoEvents.length,
      metrics: 46,
      metric_names: ["http.req.ms", "db.query.ms"],
    };
  }

  async getTelemetryMetricSeries(): Promise<{ items: MetricPoint[] }> {
    await this.delay();
    const now = Date.now();
    return {
      items: Array.from({ length: 12 }, (_, i) => {
        const avg = 110 + Math.sin(i / 2) * 40;
        return {
          ts: new Date(now - (11 - i) * 900_000).toISOString(),
          avg,
          p50: avg * 0.9,
          p95: avg * 1.8,
          max: avg * 2.2,
          count: 12 + i,
        };
      }),
    };
  }

  /* ---------------- integrations, webhooks, alerts, inbound ---------------- */

  async listIntegrations(): Promise<{ items: Integration[] }> {
    await this.delay();
    return { items: demoIntegrations.map((i) => ({ ...i })) };
  }

  async createIntegration(data: { requestBody?: { name?: string; base_url?: string; api_key?: string; site_id?: string } }): Promise<Integration> {
    await this.delay();
    const item: Integration = {
      id: `demo-int-${Date.now()}`,
      project_id: "proj-1",
      type: Integration.type.RYBBIT,
      name: data.requestBody?.name ?? "connector",
      base_url: data.requestBody?.base_url ?? "https://analytics.example.com",
      site_id: data.requestBody?.site_id || undefined,
      status: Integration.status.UNKNOWN,
      has_credentials: !!data.requestBody?.api_key,
      created_at: new Date().toISOString(),
    };
    demoIntegrations = [...demoIntegrations, item];
    pushAudit("integration.created", "integration", item.id, { name: item.name });
    return item;
  }

  async deleteIntegration(data: { integrationId?: string }) {
    await this.delay();
    demoIntegrations = demoIntegrations.filter((i) => i.id !== data.integrationId);
    pushAudit("integration.deleted", "integration", data.integrationId ?? "");
    return {};
  }

  async testIntegration(data: { integrationId?: string }): Promise<IntegrationTestResult> {
    await this.delay();
    const item = demoIntegrations.find((i) => i.id === data.integrationId);
    if (item) {
      item.status = Integration.status.OK;
      item.last_health_at = new Date().toISOString();
    }
    return { ok: true, status_code: 200 };
  }

  async getIntegrationAnalytics(data: { integrationId?: string; site?: string; days?: number }): Promise<IntegrationAnalytics> {
    await this.delay();
    const days = data.days ?? 30;
    const site = demoRybbitSites.find((s) => s.site_id === data.site) ?? demoRybbitSites[0];
    return {
      integration_id: data.integrationId ?? "demo-int-1",
      site,
      sites: demoRybbitSites,
      overview: {
        sessions: 18_432,
        pageviews: 61_908,
        users: 12_077,
        pages_per_session: 3.4,
        bounce_rate: 41.2,
        session_duration: 187,
      },
      series: Array.from({ length: days }, (_, i) => ({
        time: new Date(Date.now() - (days - 1 - i) * day).toISOString(),
        sessions: 480 + Math.round(Math.sin(i / 3) * 120),
        pageviews: 1600 + Math.round(Math.sin(i / 3) * 500),
        users: 320 + Math.round(Math.sin(i / 4) * 90),
        bounce_rate: 38 + Math.sin(i / 5) * 6,
      })),
      top_pages: [
        { value: "/", count: 14_203 },
        { value: "/pricing", count: 6_811 },
        { value: "/docs/getting-started", count: 5_902 },
        { value: "/blog/launch", count: 3_114 },
      ],
      top_referrers: [
        { value: "google.com", count: 7_540 },
        { value: "news.ycombinator.com", count: 2_307 },
        { value: "github.com", count: 1_882 },
      ],
      window_days: days,
    };
  }

  async listWebhooks(): Promise<{ items: Webhook[] }> {
    await this.delay();
    return { items: demoWebhooks.map((w) => ({ ...w, events: [...w.events] })) };
  }

  async createWebhook(data: { requestBody?: { url?: string; secret?: string; events?: string[]; enabled?: boolean } }): Promise<WebhookCreateResponse> {
    await this.delay();
    const generated = !data.requestBody?.secret;
    const hook: Webhook = {
      id: `demo-hook-${Date.now()}`,
      project_id: "proj-1",
      url: data.requestBody?.url ?? "https://hooks.example.com/grille",
      events: data.requestBody?.events ?? [],
      enabled: data.requestBody?.enabled ?? true,
      has_secret: true,
      created_at: new Date().toISOString(),
    };
    demoWebhooks = [...demoWebhooks, hook];
    pushAudit("webhook.created", "webhook", hook.id, { name: hook.url });
    return { ...hook, secret: generated ? `demo-secret-${Math.random().toString(36).slice(2, 18)}` : undefined };
  }

  async updateWebhook(data: { webhookId?: string; requestBody?: Partial<Webhook> & { secret?: string } }): Promise<WebhookCreateResponse> {
    await this.delay();
    const hook = demoWebhooks.find((w) => w.id === data.webhookId);
    if (hook && data.requestBody) {
      if (data.requestBody.url !== undefined) hook.url = data.requestBody.url;
      if (data.requestBody.events !== undefined) hook.events = data.requestBody.events;
      if (data.requestBody.enabled !== undefined) hook.enabled = data.requestBody.enabled;
      if (data.requestBody.secret !== undefined) hook.has_secret = true;
    }
    return { ...(hook as Webhook) };
  }

  async deleteWebhook(data: { webhookId?: string }) {
    await this.delay();
    demoWebhooks = demoWebhooks.filter((w) => w.id !== data.webhookId);
    pushAudit("webhook.deleted", "webhook", data.webhookId ?? "");
    return {};
  }

  async listWebhookDeliveries(data: { webhookId?: string }): Promise<{ items: WebhookDelivery[] }> {
    await this.delay();
    return { items: demoDeliveries.filter((d) => d.webhook_id === data.webhookId).map((d) => ({ ...d })) };
  }

  async testWebhook(data: { webhookId?: string }): Promise<WebhookDelivery> {
    await this.delay();
    const delivery: WebhookDelivery = {
      id: `demo-del-${Date.now()}`,
      webhook_id: data.webhookId ?? "demo-hook-1",
      event_type: "webhook.test",
      status: WebhookDelivery.status.DELIVERED,
      attempts: 1,
      last_status_code: 200,
      delivered_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };
    demoDeliveries.unshift(delivery);
    return delivery;
  }

  async listAlertRules() {
    await this.delay();
    return { items: demoAlertRules.map((r) => ({ ...r, config: { ...r.config }, firing: [...r.firing] })) };
  }

  async createAlertRule(args: { requestBody: { name: string; kind: AlertRule.kind; config?: AlertRule["config"]; enabled?: boolean } }) {
    await this.delay();
    const now = new Date().toISOString();
    const rule: AlertRule = {
      id: `alr-${Date.now()}`,
      project_id: "proj-1",
      name: args.requestBody.name,
      kind: args.requestBody.kind,
      config: args.requestBody.config ?? {},
      enabled: args.requestBody.enabled ?? true,
      firing: [],
      created_at: now,
      updated_at: now,
    };
    demoAlertRules = [rule, ...demoAlertRules];
    pushAudit("alert.created", "alert", rule.id, { name: rule.name });
    return rule;
  }

  async updateAlertRule(args: { ruleId: string; requestBody: { name?: string; kind?: AlertRule.kind; config?: AlertRule["config"]; enabled?: boolean } }) {
    await this.delay();
    const rule = demoAlertRules.find((r) => r.id === args.ruleId);
    if (!rule) throw new Error("Alert rule not found");
    if (args.requestBody.name !== undefined) rule.name = args.requestBody.name;
    if (args.requestBody.kind !== undefined) rule.kind = args.requestBody.kind;
    if (args.requestBody.config !== undefined) rule.config = args.requestBody.config;
    if (args.requestBody.enabled !== undefined) rule.enabled = args.requestBody.enabled;
    rule.updated_at = new Date().toISOString();
    return { ...rule };
  }

  async deleteAlertRule(args: { ruleId: string }) {
    await this.delay();
    demoAlertRules = demoAlertRules.filter((r) => r.id !== args.ruleId);
    pushAudit("alert.deleted", "alert", args.ruleId);
    return {};
  }

  async listInboundHooks() {
    await this.delay();
    return { items: demoInboundHooks.map((h) => ({ ...h })) };
  }

  async createInboundHook(args: { requestBody: { name: string; mode?: InboundHook.mode; job_id?: string; function_id?: string; secret?: string; enabled?: boolean } }) {
    await this.delay();
    const token = `inh_demo_${Math.random().toString(16).slice(2, 12)}`;
    const hook: InboundHook = {
      id: `inh-${Date.now()}`,
      project_id: "proj-1",
      name: args.requestBody.name,
      token,
      url: `${window.location.origin}/api/v1/hooks/${token}`,
      mode: args.requestBody.mode ?? InboundHook.mode.EVENT,
      job_id: args.requestBody.job_id,
      function_id: args.requestBody.function_id,
      has_secret: !!args.requestBody.secret,
      enabled: args.requestBody.enabled ?? true,
      last_received_at: null,
      created_at: new Date().toISOString(),
    };
    demoInboundHooks = [hook, ...demoInboundHooks];
    pushAudit("inbound_hook.created", "inbound_hook", hook.id, { name: hook.name });
    return hook;
  }

  async deleteInboundHook(args: { hookId: string }) {
    await this.delay();
    demoInboundHooks = demoInboundHooks.filter((h) => h.id !== args.hookId);
    pushAudit("inbound_hook.deleted", "inbound_hook", args.hookId);
    return {};
  }

  /* ---------------- automation, jobs, presence, events ---------------- */

  async listScheduledJobs(): Promise<{ items: ScheduledJob[] }> {
    await this.delay();
    return { items: demoJobs.map((job) => ({ ...job })) };
  }

  async createScheduledJob(data: {
    requestBody?: { name?: string; schedule?: string; url?: string; function_id?: string; secret?: string; payload?: Record<string, unknown>; enabled?: boolean };
  }): Promise<ScheduledJobCreateResponse> {
    await this.delay();
    const generated = !data.requestBody?.secret && !data.requestBody?.function_id;
    const job: ScheduledJob = {
      id: `demo-job-${Date.now()}`,
      project_id: "proj-1",
      name: data.requestBody?.name ?? "untitled",
      schedule: data.requestBody?.schedule ?? "0 * * * *",
      url: data.requestBody?.url ?? "",
      function_id: data.requestBody?.function_id ?? null,
      payload: (data.requestBody?.payload ?? {}) as Record<string, never>,
      enabled: data.requestBody?.enabled ?? true,
      has_secret: true,
      last_status: null,
      next_run_at: new Date(Date.now() + 3_600_000).toISOString(),
      created_at: new Date().toISOString(),
    };
    demoJobs = [...demoJobs, job];
    pushAudit("job.created", "job", job.id, { name: job.name });
    return { ...job, secret: generated ? `demo-secret-${Math.random().toString(36).slice(2, 18)}` : undefined };
  }

  async updateScheduledJob(data: { jobId?: string; requestBody?: Partial<ScheduledJob> & { secret?: string } }): Promise<ScheduledJob> {
    await this.delay();
    const job = demoJobs.find((j) => j.id === data.jobId);
    if (job && data.requestBody) {
      if (data.requestBody.name !== undefined) job.name = data.requestBody.name;
      if (data.requestBody.schedule !== undefined) job.schedule = data.requestBody.schedule;
      if (data.requestBody.url !== undefined) job.url = data.requestBody.url;
      if (data.requestBody.function_id !== undefined) job.function_id = data.requestBody.function_id || null;
      if (data.requestBody.payload !== undefined) job.payload = data.requestBody.payload;
      if (data.requestBody.enabled !== undefined) job.enabled = data.requestBody.enabled;
      if (data.requestBody.secret) job.has_secret = true;
    }
    return { ...(job as ScheduledJob) };
  }

  async deleteScheduledJob(data: { jobId?: string }) {
    await this.delay();
    demoJobs = demoJobs.filter((j) => j.id !== data.jobId);
    pushAudit("job.deleted", "job", data.jobId ?? "");
    return {};
  }

  async listScheduledJobRuns(data: { jobId?: string; limit?: number }): Promise<{ items: ScheduledJobRun[] }> {
    await this.delay();
    return { items: (demoJobRuns[data.jobId ?? ""] ?? []).slice(0, data.limit ?? 50).map((r) => ({ ...r })) };
  }

  async runScheduledJob(data: { jobId?: string }): Promise<ScheduledJobRun> {
    await this.delay();
    const jobID = data.jobId ?? "demo-job-1";
    const run: ScheduledJobRun = {
      id: `demo-run-${Date.now()}`,
      job_id: jobID,
      status: ScheduledJobRun.status.SUCCESS,
      triggered_by: ScheduledJobRun.triggered_by.MANUAL,
      status_code: 200,
      duration_ms: Math.floor(Math.random() * 400) + 50,
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
    };
    (demoJobRuns[jobID] ??= []).unshift(run);
    const job = demoJobs.find((j) => j.id === jobID);
    if (job) {
      job.last_run_at = run.started_at;
      job.last_status = ScheduledJob.last_status.SUCCESS;
    }
    pushAudit("job.run", "job", jobID, { name: job?.name });
    return run;
  }

  async publishProjectEvent(args: { requestBody: { type: string; data?: Record<string, unknown> } }) {
    await this.delay();
    if (!args.requestBody.type.startsWith("custom.")) {
      throw new Error("Client event type must start with custom.");
    }
    pushAudit("event.published", "event", args.requestBody.type, { name: args.requestBody.type });
    return { published: args.requestBody.type };
  }

  async getRealtimePresence() {
    await this.delay(40);
    return { online: 3 };
  }

  async createDeployMarker(data: { requestBody?: { version?: string; ref?: string; environment?: string; note?: string } }): Promise<DeployMarker> {
    await this.delay();
    pushAudit("deploy.marker", "deploy", data.requestBody?.version || data.requestBody?.ref || "deploy", { name: data.requestBody?.version || data.requestBody?.ref });
    return { ...(data.requestBody ?? {}), recorded_at: new Date().toISOString() };
  }
}

export const demoService = new DemoService();
