import {
  PlatformService,
  ProjectsService,
  type CreateApiKeyRequest,
  type CreatedApiKey,
  type OrganizationSummary,
  type Project,
} from "@grille/api-client";
import { createContext, createEffect, createMemo, createSignal, onCleanup, onMount, useContext, type ParentProps } from "solid-js";
import { errorMessage } from "../lib/api";
import { parseView, viewHash, type ViewType } from "../lib/views";
import { api, createFetch } from "./fetch";
import { navEntry } from "./nav";
import { user } from "./session";

export interface LogEntry {
  id: number;
  kind: "you" | "done" | "failed" | "note";
  text: string;
  at: Date;
  /** Where the entry leads, for search results. */
  view?: ViewType;
}

export interface NewKey {
  name: string;
  prefix: string;
  secret: string;
  scopes: readonly string[];
}

function stored(key: string): string | undefined {
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Blocked storage: the choice lasts for this visit.
  }
}

function createWorkspace() {
  /* Where we are. The hash is the address of the open page. */
  const [view, setView] = createSignal<ViewType>(parseView(location.hash));
  const go = (next: ViewType) => {
    setView(next);
    if (location.hash === viewHash(next)) return;
    history.pushState(null, "", `${location.pathname}${location.search}${viewHash(next)}`);
  };
  onMount(() => {
    const sync = () => setView(parseView(location.hash));
    addEventListener("hashchange", sync);
    addEventListener("popstate", sync);
    onCleanup(() => {
      removeEventListener("hashchange", sync);
      removeEventListener("popstate", sync);
    });
  });
  createEffect(() => {
    document.title = view() === "dashboard" ? "Grille" : `${navEntry(view()).label} - Grille`;
    scrollTo?.(0, 0);
  });

  const [theme, setTheme] = createSignal<"dark" | "light">(stored("grille_theme") === "light" ? "light" : "dark");
  createEffect(() => {
    document.documentElement.classList.toggle("light", theme() === "light");
    store("grille_theme", theme());
  });

  /* Organization and project. The last pair survives a reload. */
  const [orgID, setOrgID] = createSignal(stored("grille_org"));
  const [projectID, setProjectID] = createSignal(stored("grille_project"));

  const me = createFetch(() => user()?.id, () => api(PlatformService).getMe(), { keep: true });
  const orgs = () => me.data()?.organizations ?? [];
  const org = createMemo<OrganizationSummary | undefined>(() => orgs().find((item) => item.id === orgID()) ?? orgs()[0]);

  const projectList = createFetch(
    () => org()?.id,
    async (id) => ({ org: id, items: (await api(ProjectsService).listProjects({ organizationId: id })).items }),
    { keep: true },
  );
  const projects = createMemo<Project[]>(() => (projectList.data()?.org === org()?.id ? (projectList.data()?.items ?? []) : []));
  const project = createMemo<Project | undefined>(() => projects().find((item) => item.id === projectID()) ?? projects()[0]);

  createEffect(() => {
    const id = org()?.id;
    if (id) store("grille_org", id);
  });
  createEffect(() => {
    const id = project()?.id;
    if (id) store("grille_project", id);
  });

  const canOrg = () => ["owner", "admin"].includes(org()?.membershipRole ?? "");
  const canAdmin = () => project()?.membership_role === "admin";
  const canWrite = () => ["admin", "developer"].includes(project()?.membership_role ?? "");

  /* The record of what was asked and what happened. */
  const [log, setLog] = createSignal<LogEntry[]>([]);
  let entries = 0;
  const say = (kind: LogEntry["kind"], text: string, target?: ViewType) =>
    setLog((all) => [...all, { id: ++entries, kind, text, at: new Date(), view: target }].slice(-60));

  const [failure, setFailure] = createSignal("");
  const [pending, setPending] = createSignal<ReadonlySet<string>>(new Set());

  /** Runs one change: marks it busy, records the outcome, resolves to whether it worked. */
  const act = async (key: string, done: string, task: () => Promise<unknown>): Promise<boolean> => {
    setPending((set) => new Set(set).add(key));
    setFailure("");
    try {
      await task();
      if (done) say("done", done);
      return true;
    } catch (cause) {
      const text = errorMessage(cause, "That did not work");
      setFailure(text);
      say("failed", text);
      return false;
    } finally {
      setPending((set) => {
        const next = new Set(set);
        next.delete(key);
        return next;
      });
    }
  };

  const [newKey, setNewKey] = createSignal<NewKey>();
  const [secretDraft, setSecretDraft] = createSignal<string>();
  const cutKey = async (name: string, scopes: NonNullable<CreateApiKeyRequest["scopes"]>) => {
    const id = project()?.id;
    if (!id) return false;
    let created: CreatedApiKey | undefined;
    const ok = await act("key-create", `Cut the key ${name}`, async () => {
      created = await api(ProjectsService).createApiKey({
        projectId: id,
        requestBody: { name, scopes: [...scopes] },
      });
    });
    if (created) setNewKey({ name, prefix: created.prefix, secret: created.secret, scopes });
    return ok;
  };

  return {
    user,
    /** Instance administrators, the only ones who can see sign-ins and instance settings. */
    isInstanceAdmin: () => user()?.role === "admin",
    view,
    go,
    theme,
    setTheme,
    orgs,
    org,
    selectOrg: setOrgID,
    projects,
    project,
    selectProject: setProjectID,
    loading: () => !me.data() || (!!org() && projectList.data()?.org !== org()?.id),
    loadError: () => me.error() || projectList.error(),
    reload: async () => {
      await me.reload();
      await projectList.reload();
    },
    canOrg,
    canAdmin,
    canWrite,
    log,
    say,
    clearLog: () => setLog([]),
    act,
    failure,
    fail: setFailure,
    clearFailure: () => setFailure(""),
    busy: (key: string) => pending().has(key),
    newKey,
    setNewKey,
    cutKey,
    /** A secret name typed into the Line, waiting for the vault form to pick it up. */
    secretDraft,
    setSecretDraft,
  };
}

export type Workspace = ReturnType<typeof createWorkspace>;

const Context = createContext<Workspace>();

export function WorkspaceProvider(props: ParentProps) {
  return <Context.Provider value={createWorkspace()}>{props.children}</Context.Provider>;
}

export function useWorkspace(): Workspace {
  const workspace = useContext(Context);
  if (!workspace) throw new Error("useWorkspace needs a WorkspaceProvider above it");
  return workspace;
}
