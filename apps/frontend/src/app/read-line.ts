// Reads one typed sentence and says what it would do. No model is involved:
// a fixed set of verbs, some forgiveness about filler words, and an exact plan
// shown before anything runs. Nothing here deletes.

import { slugify } from "../lib/slug";
import type { ViewType } from "../lib/views";
import { NAV_ENTRIES } from "./nav";

export type Scope = "ingest" | "read" | "write" | "admin";

export type Intent =
  | { do: "open"; view: ViewType }
  | { do: "theme"; to?: "dark" | "light" }
  | { do: "leave" }
  | { do: "help" }
  | { do: "clear" }
  | { do: "publish"; type: string }
  | { do: "project" | "collection"; name: string; slug: string }
  | { do: "bucket"; name: string; slug: string; visibility: "private" | "public" }
  | { do: "key"; name: string; scope: Scope }
  | { do: "seal"; name: string }
  | { do: "run" | "invoke" | "switch"; id: string; name: string }
  | { do: "invite"; email: string; role: "admin" | "member" }
  | { do: "find"; text: string };

export interface Named {
  id: string;
  name: string;
  slug?: string;
}

/** What the project holds right now, so names can be checked before running. */
export interface Known {
  projects: readonly Named[];
  jobs: readonly Named[];
  functions: readonly Named[];
}

export interface Reading {
  intent?: Intent;
  /** What will happen, in one sentence. Set when intent is. */
  plan?: string;
  /** Why it cannot run yet. */
  problem?: string;
}

export const EXAMPLES = [
  { text: "open telemetry", about: "Go to a page" },
  { text: "key ci-deploy write", about: "Cut an API key with one scope" },
  { text: "create bucket avatars public", about: "Or a collection, or a project" },
  { text: "seal STRIPE_SECRET", about: "Store a secret in the vault" },
  { text: "run nightly-rollup", about: "Start a schedule or a function now" },
  { text: "invite sam@example.com as admin", about: "Add someone to the organization" },
  { text: "find avatars", about: "Search names across the project" },
  { text: "publish custom.ping", about: "Send a custom event to realtime and webhooks" },
  { text: "switch to Mobile App", about: "Change project" },
  { text: "clear", about: "Clear the Line log" },
] as const;

const SCOPES: readonly Scope[] = ["ingest", "read", "write", "admin"];
const FILLER = /^(?:please|hey|ok|can you|could you|i want to|i need to|i'd like to|let's|now)\s+/i;
const EMAIL = /[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+/;

const ready = (intent: Intent, plan: string): Reading => ({ intent, plan });
const stuck = (problem: string): Reading => ({ problem });

export function readLine(input: string, known: Known): Reading {
  let text = input.trim().replace(/[.!?]+$/, "").replace(/\s+/g, " ");
  while (FILLER.test(text)) text = text.replace(FILLER, "");
  if (!text) return {};

  const [first, ...others] = text.split(" ");
  const verb = first.toLowerCase();
  const rest = others.join(" ");

  switch (verb) {
    case "help":
      return ready({ do: "help" }, "Show what the Line understands");
    case "clear":
      return ready({ do: "clear" }, "Clear the Line log");
    case "publish":
    case "emit": {
      const eventType = rest.trim();
      if (!eventType.startsWith("custom.") || !/^custom\.[a-z0-9._-]+$/i.test(eventType)) {
        return stuck("Custom events must start with custom., for example: publish custom.ping");
      }
      return ready({ do: "publish", type: eventType }, `Publish custom event ${eventType}`);
    }
    case "open":
    case "go":
    case "show":
    case "view": {
      const wanted = rest.replace(/^(?:to|me|the|my)\s+/gi, "").replace(/^the\s+/i, "");
      return openPage(wanted) ?? stuck(wanted ? `There is no page called "${wanted}"` : "Name a page, for example: open telemetry");
    }
    case "theme":
    case "dark":
    case "light": {
      const to = verb === "theme" ? rest.toLowerCase() : verb;
      if (to === "dark" || to === "light") return ready({ do: "theme", to }, `Switch to the ${to} theme`);
      return ready({ do: "theme" }, "Switch between dark and light");
    }
    case "logout":
    case "leave":
      return ready({ do: "leave" }, "Sign out");
    case "sign":
      return /^out$/i.test(rest) ? ready({ do: "leave" }, "Sign out") : stuck("Did you mean: sign out");
    case "create":
    case "new":
    case "make":
    case "add":
    case "cut":
      return create(rest);
    case "key":
      return key(rest);
    case "seal":
    case "store":
    case "secret":
      return seal(rest);
    case "run":
    case "invoke":
    case "start":
    case "trigger":
      return run(rest, known);
    case "invite":
      return invite(rest);
    case "switch":
    case "use": {
      const wanted = rest.replace(/^(?:to\s+)?(?:the\s+)?(?:project\s+)?/i, "");
      const project = match(wanted, known.projects);
      if (project) return ready({ do: "switch", id: project.id, name: project.name }, `Switch to ${project.name}`);
      return stuck(wanted ? `No project called "${wanted}"` : "Name a project, for example: switch to Mobile App");
    }
    case "find":
    case "search": {
      const wanted = rest.replace(/^for\s+/i, "");
      return wanted ? ready({ do: "find", text: wanted }, `Search this project for "${wanted}"`) : stuck("Say what to look for");
    }
    default:
      return openPage(text) ?? stuck(`"${first}" is not a command. Type help to see what works`);
  }
}

function openPage(wanted: string): Reading | undefined {
  const text = wanted.toLowerCase();
  if (!text) return undefined;
  const entry =
    NAV_ENTRIES.find((e) => e.label.toLowerCase() === text || e.words.includes(text)) ??
    NAV_ENTRIES.find((e) => text.length > 1 && e.label.toLowerCase().startsWith(text));
  return entry && ready({ do: "open", view: entry.id }, `Open ${entry.label}`);
}

function create(rest: string): Reading {
  const text = rest.replace(/^(?:an?|the|new)\s+/i, "");
  const found = /^(project|bucket|collection|(?:api\s+)?key|secret)\b\s*(?:called|named)?\s*(.*)$/i.exec(text);
  if (!found) return stuck("Create what? A project, bucket, collection, key or secret");
  const kind = found[1].toLowerCase();
  const tail = found[2];
  if (kind.endsWith("key")) return key(tail);
  if (kind === "secret") return seal(tail);

  const visibility = /\s+public$/i.test(` ${tail}`) ? "public" : "private";
  const name = unquote(kind === "bucket" ? tail.replace(/\s*\b(?:public|private)$/i, "") : tail);
  const slug = slugify(name);
  if (!slug) return stuck(`Give the ${kind} a name, for example: create ${kind} avatars`);
  if (kind === "bucket") return ready({ do: "bucket", name, slug, visibility }, `Create the ${visibility} bucket "${name}"`);
  return ready({ do: kind as "project" | "collection", name, slug }, `Create the ${kind} "${name}"`);
}

function key(rest: string): Reading {
  const words = rest.replace(/^(?:for|called|named)\s+/i, "").replace(/\s+(?:with|scope|scoped|access|to)\b/gi, "").split(" ").filter(Boolean);
  const last = words[words.length - 1]?.toLowerCase() as Scope;
  // Least access by default: a key named without a scope can only read.
  const scope = SCOPES.includes(last) ? last : "read";
  if (SCOPES.includes(last)) words.pop();
  const name = unquote(words.join(" "));
  if (!name) return stuck("Name the key, for example: key ci-deploy write");
  return ready({ do: "key", name, scope }, `Cut a key named "${name}" with ${scope} access`);
}

function seal(rest: string): Reading {
  const name = rest.replace(/^(?:an?\s+)?secret\s+/i, "").trim();
  if (/[=:]/.test(name)) return stuck("Leave the value out. You type it in the form, where it stays hidden");
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return stuck("Name it like an environment variable, for example: seal STRIPE_SECRET");
  return ready({ do: "seal", name }, `Open the vault form for ${name}`);
}

function run(rest: string, known: Known): Reading {
  const wanted = rest.replace(/^(?:the\s+)?(?:job|schedule|function)?\s*/i, "");
  if (!wanted) return stuck("Name a schedule or a function, for example: run nightly-rollup");
  const job = match(wanted, known.jobs);
  if (job) return ready({ do: "run", id: job.id, name: job.name }, `Run the schedule ${job.name} now`);
  const fn = match(wanted, known.functions);
  if (fn) return ready({ do: "invoke", id: fn.id, name: fn.name }, `Invoke ${fn.name} with an empty payload`);
  return stuck(`No schedule or function called "${wanted}"`);
}

function invite(rest: string): Reading {
  const email = EMAIL.exec(rest)?.[0];
  if (!email) return stuck("Add an email address, for example: invite sam@example.com");
  const role = /\badmin\b/i.test(rest.replace(email, "")) ? "admin" : "member";
  return ready({ do: "invite", email, role }, `Invite ${email} as ${role}`);
}

function match(wanted: string, items: readonly Named[]): Named | undefined {
  const text = unquote(wanted).toLowerCase();
  if (!text) return undefined;
  return (
    items.find((item) => item.name.toLowerCase() === text || item.slug === text) ??
    only(items.filter((item) => item.name.toLowerCase().startsWith(text)))
  );
}

/** A prefix only counts when it can mean one thing. */
function only<T>(items: T[]): T | undefined {
  return items.length === 1 ? items[0] : undefined;
}

function unquote(text: string): string {
  return text.trim().replace(/^["'](.*)["']$/, "$1");
}
