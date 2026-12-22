import { OrganizationsService } from "@grille/api-client";
import { For, Match, Show, Switch, createEffect, createSignal, on, onCleanup, onMount, type JSX } from "solid-js";
import { CipherBand } from "../cipher/CipherBand";
import { Mark } from "../cipher/Mark";
import { demoService } from "../lib/demo-mode";
import type { ViewType } from "../lib/views";
import { Agents } from "../features/agents/Agents";
import { KeySheet } from "../features/agents/KeySheet";
import { Audit } from "../features/audit/Audit";
import { Collections } from "../features/collections/Collections";
import { Connections } from "../features/connections/Connections";
import { Databases } from "../features/databases/Databases";
import { Functions } from "../features/functions/Functions";
import { Members } from "../features/members/Members";
import { Overview } from "../features/overview/Overview";
import { Projects } from "../features/projects/Projects";
import { Schedules } from "../features/schedules/Schedules";
import { Settings } from "../features/settings/Settings";
import { SignIns } from "../features/signins/SignIns";
import { Storage } from "../features/storage/Storage";
import { Telemetry } from "../features/telemetry/Telemetry";
import { Vault } from "../features/vault/Vault";
import { Button, IconButton } from "../ui/controls";
import { IconClose, IconMenu } from "../ui/icons";
import { Empty, Failed, Loading } from "../ui/layout";
import { demo } from "./fetch";
import { InstallNotice } from "./InstallNotice";
import { Line } from "./Line";
import { NAV, NAV_ENTRIES, navEntry } from "./nav";
import { createHealth, signOut } from "./session";
import { useWorkspace } from "./workspace";

/** Pages that work without a project. */
const WITHOUT_PROJECT: readonly ViewType[] = ["projects", "settings", "auth"];

const PAGES: Record<ViewType, () => JSX.Element> = {
  dashboard: Overview,
  databases: Databases,
  collections: Collections,
  storage: Storage,
  functions: Functions,
  automation: Schedules,
  integrations: Connections,
  telemetry: Telemetry,
  audit: Audit,
  agents: Agents,
  vault: Vault,
  members: Members,
  auth: SignIns,
  projects: Projects,
  settings: Settings,
};

export function Shell() {
  const ws = useWorkspace();
  const [menu, setMenu] = createSignal(false);
  const [turns, setTurns] = createSignal(0);
  createEffect(on(ws.view, () => setTurns((n) => n + 1), { defer: true }));
  const chord = createChord(ws.go);

  const page = () => {
    const Page = PAGES[ws.view()];
    return <Page />;
  };

  return (
    <div class="shell">
      <a class="skip" href="#page">Skip to the page</a>
      <aside class={`rail ${menu() ? "rail-open" : ""} ${chord() ? "rail-listening" : ""}`}>
        <div class="rail-top">
          <button type="button" class="brand" onClick={() => ws.go("dashboard")} aria-label="Grille, go to Overview">
            <Mark turns={turns()} />
            <span>Grille</span>
          </button>
          <IconButton class="rail-toggle" label={menu() ? "Close the menu" : "Open the menu"} aria-expanded={menu()} onClick={() => setMenu(!menu())}>
            {menu() ? <IconClose /> : <IconMenu />}
          </IconButton>
        </div>
        <div class="rail-body">
          <Place />
          <nav aria-label="Pages">
            <For each={NAV}>
              {(group) => (
                <div class="nav-group">
                  <Show when={group.title}><h2>{group.title}</h2></Show>
                  <For each={group.entries.filter((entry) => entry.id !== "auth" || ws.isInstanceAdmin())}>
                    {(entry) => (
                      <button
                        type="button"
                        class="nav-item"
                        aria-current={ws.view() === entry.id ? "page" : undefined}
                        onClick={() => {
                          ws.go(entry.id);
                          setMenu(false);
                        }}
                      >
                        <span class="nav-key" aria-hidden="true">{entry.key}</span>
                        {entry.label}
                      </button>
                    )}
                  </For>
                </div>
              )}
            </For>
          </nav>
          <Account />
        </div>
      </aside>

      <main id="page" class="main" tabindex="-1">
        <CipherBand title={navEntry(ws.view()).label} />
        <div class="page">
          <Notices />
          <Show when={!ws.loadError()} fallback={<Failed text={ws.loadError()} retry={ws.reload} />}>
            <Switch fallback={<Loading rows={6} />}>
              <Match when={WITHOUT_PROJECT.includes(ws.view()) && !ws.loading()}>{page()}</Match>
              <Match when={ws.project()?.id} keyed>{(_) => <>{page()}</>}</Match>
              <Match when={!ws.loading()}><NoProject /></Match>
            </Switch>
          </Show>
        </div>
      </main>

      <Line />
      <KeySheet />
    </div>
  );
}

/** g, then a letter, opens a page. Ignored while typing. */
function createChord(go: (view: ViewType) => void) {
  const [listening, setListening] = createSignal(false);
  onMount(() => {
    let timer: ReturnType<typeof setTimeout>;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.metaKey || event.ctrlKey || event.altKey || target.closest("input, textarea, select, dialog")) return;
      const letter = event.key.toUpperCase();
      if (listening()) {
        setListening(false);
        const entry = NAV_ENTRIES.find((item) => item.key === letter);
        if (entry) {
          event.preventDefault();
          go(entry.id);
        }
      } else if (letter === "G") {
        setListening(true);
        clearTimeout(timer);
        timer = setTimeout(() => setListening(false), 1500);
      }
    };
    addEventListener("keydown", onKey);
    onCleanup(() => {
      clearTimeout(timer);
      removeEventListener("keydown", onKey);
    });
  });
  return listening;
}

/** Which organization and project everything on screen belongs to. */
function Place() {
  const ws = useWorkspace();
  return (
    <div class="place">
      <Show when={ws.orgs().length > 1} fallback={<span class="place-org">{ws.org()?.name}</span>}>
        <select class="place-org" aria-label="Organization" onChange={(event) => ws.selectOrg(event.currentTarget.value)}>
          <For each={ws.orgs()}>{(org) => <option value={org.id} selected={org.id === ws.org()?.id}>{org.name}</option>}</For>
        </select>
      </Show>
      <Show when={ws.projects().length > 0} fallback={<span class="place-project">No project yet</span>}>
        <select class="place-project" aria-label="Project" onChange={(event) => ws.selectProject(event.currentTarget.value)}>
          <For each={ws.projects()}>{(project) => <option value={project.id} selected={project.id === ws.project()?.id}>{project.name}</option>}</For>
        </select>
      </Show>
    </div>
  );
}

const HEALTH: Record<string, [tone: string, label: string]> = {
  ok: ["ok", "Server is up"],
  degraded: ["warn", "Server is degraded"],
  error: ["bad", "Server has a problem"],
  unreachable: ["bad", "Server is unreachable"],
  checking: ["plain", "Checking the server"],
};

function Account() {
  const ws = useWorkspace();
  const health = createHealth();
  const state = () => HEALTH[health()] ?? HEALTH.error;
  return (
    <div class="account">
      <p class="account-health"><span class={`lamp lamp-${state()[0]}`} aria-hidden="true" />{state()[1]}</p>
      <p class="account-name" title={ws.user()?.email}>{ws.user()?.name || ws.user()?.email}</p>
      <div class="account-actions">
        <button type="button" onClick={() => ws.setTheme(ws.theme() === "dark" ? "light" : "dark")}>
          {ws.theme() === "dark" ? "Light" : "Dark"}
        </button>
        <button type="button" onClick={signOut}>{demo ? "Leave demo" : "Sign out"}</button>
      </div>
    </div>
  );
}

function Notices() {
  const ws = useWorkspace();
  const params = new URLSearchParams(location.search);
  const [token, setToken] = createSignal(params.get("invitation") ?? params.get("invitationToken"));
  const accept = async () => {
    const ok = await ws.act("invitation-accept", "Joined. Welcome in", () =>
      demo ? demoService.acceptInvitation() : OrganizationsService.acceptInvitation({ requestBody: { token: token()! } }),
    );
    if (!ok) return;
    setToken(null);
    history.replaceState({}, "", location.pathname);
    await ws.reload();
    ws.go("dashboard");
  };
  return (
    <>
      <Show when={token()}>
        <div class="notice">
          <p>You have an invitation to an organization on this server.</p>
          <Button tone="primary" small busy={ws.busy("invitation-accept")} onClick={() => void accept()}>Accept it</Button>
        </div>
      </Show>
      <InstallNotice />
    </>
  );
}

function NoProject() {
  const ws = useWorkspace();
  return (
    <Empty
      title={ws.org() ? "There is no project here yet" : "Start with an organization"}
      action={
        <Button tone="primary" onClick={() => ws.go(ws.org() ? "projects" : "settings")}>
          {ws.org() ? "Create a project" : "Create an organization"}
        </Button>
      }
    >
      {ws.org() ? "A project holds data, code, secrets and the keys that open them." : "An organization holds projects and the people who work on them."}
    </Empty>
  );
}
