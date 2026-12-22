import {
  AutomationService,
  CollectionsService,
  CreateBucketRequest,
  CreateInvitationRequest,
  FunctionsService,
  OrganizationsService,
  ProjectsService,
  SecretsService,
  StorageService,
} from "@grille/api-client";
import { For, Show, createEffect, createMemo, createSignal, on, onCleanup, onMount } from "solid-js";
import { Decipher } from "../cipher/Decipher";
import type { ViewType } from "../lib/views";
import { plural } from "../lib/format";
import { invokeFunction } from "../lib/invoke";
import { Button, IconButton } from "../ui/controls";
import { IconClose } from "../ui/icons";
import { api, createFetch } from "./fetch";
import { EXAMPLES, readLine, type Intent } from "./read-line";
import { signOut } from "./session";
import { useWorkspace } from "./workspace";

/** The command line at the foot of every page. Says what it will do before it does it. */
export function Line() {
  const ws = useWorkspace();
  const [text, setText] = createSignal("");
  const [open, setOpen] = createSignal(false);
  const [showHelp, setShowHelp] = createSignal(false);
  const [used, setUsed] = createSignal(false);
  const history: string[] = [];
  let at = 0;
  let input!: HTMLInputElement;
  let root!: HTMLDivElement;
  let scroller: HTMLOListElement | undefined;

  // Names are only needed once someone starts typing.
  const names = createFetch(
    () => (used() ? ws.project()?.id : undefined),
    async (projectId) => {
      const [jobs, functions] = await Promise.all([
        api(AutomationService).listScheduledJobs({ projectId }),
        api(FunctionsService).listFunctions({ projectId }),
      ]);
      return { jobs: jobs.items, functions: functions.items };
    },
  );

  const reading = createMemo(() =>
    readLine(text(), { projects: ws.projects(), jobs: names.data()?.jobs ?? [], functions: names.data()?.functions ?? [] }),
  );
  const last = () => ws.log().at(-1);

  onMount(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.focus();
        input.select();
      }
    };
    const onPress = (event: PointerEvent) => {
      if (!root.contains(event.target as Node)) setOpen(false);
    };
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onPress);
    onCleanup(() => {
      removeEventListener("keydown", onKey);
      removeEventListener("pointerdown", onPress);
    });
  });

  createEffect(on([() => ws.log().length, open], () => queueMicrotask(() => scroller?.scrollTo({ top: scroller.scrollHeight }))));

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const { intent, problem } = reading();
    if (!text().trim()) return;
    ws.say("you", text().trim());
    history.push(text());
    at = history.length;
    if (!intent) {
      ws.say("note", problem ?? "That is not a command");
      setOpen(true);
      return;
    }
    setText("");
    void run(intent);
  };

  const recall = (step: number) => {
    at = Math.max(0, Math.min(history.length, at + step));
    setText(history[at] ?? "");
  };

  const leaveTo = (view: ViewType) => {
    ws.go(view);
    setOpen(false);
  };

  async function run(intent: Intent) {
    const projectId = ws.project()?.id;
    switch (intent.do) {
      case "open":
        return leaveTo(intent.view);
      case "theme":
        return void ws.setTheme(intent.to ?? (ws.theme() === "dark" ? "light" : "dark"));
      case "leave":
        return signOut();
      case "help":
        setShowHelp(true);
        return setOpen(true);
      case "clear":
        ws.clearLog();
        setShowHelp(false);
        return;
      case "switch":
        ws.selectProject(intent.id);
        return ws.say("done", `Now in ${intent.name}`);
      case "invite": {
        const organizationId = ws.org()?.id;
        if (!organizationId) return ws.say("failed", "There is no organization to invite to yet");
        const orgRole = intent.role === "admin" ? CreateInvitationRequest.orgRole.ADMIN : CreateInvitationRequest.orgRole.MEMBER;
        await ws.act("invite", `Invited ${intent.email} as ${intent.role}`, () =>
          api(OrganizationsService).createInvitation({ organizationId, requestBody: { email: intent.email, orgRole, projectId: null, projectRole: null } }),
        );
        return;
      }
      case "project": {
        const organizationId = ws.org()?.id;
        if (!organizationId) return ws.say("failed", "Create an organization in Settings first");
        await ws.act("project-create", `Created the project ${intent.name}`, async () => {
          const created = await api(ProjectsService).createProject({ organizationId, requestBody: { name: intent.name, slug: intent.slug } });
          await ws.reload();
          ws.selectProject(created.id);
        });
        return;
      }
    }

    if (!projectId) return ws.say("failed", "Create a project first, for example: create project api");
    switch (intent.do) {
      case "key":
        await ws.cutKey(intent.name, [intent.scope]);
        return;
      case "seal":
        ws.setSecretDraft(intent.name);
        return leaveTo("vault");
      case "bucket":
        if (
          await ws.act("bucket-create", `Created the bucket ${intent.name}`, () =>
            api(StorageService).createBucket({
              projectId,
              requestBody: { name: intent.name, slug: intent.slug, visibility: intent.visibility as CreateBucketRequest.visibility },
            }),
          )
        )
          leaveTo("storage");
        return;
      case "collection":
        if (
          await ws.act("collection-create", `Created the collection ${intent.name}`, () =>
            api(CollectionsService).createCollection({ projectId, requestBody: { name: intent.name, slug: intent.slug, schema: {} } }),
          )
        )
          leaveTo("collections");
        return;
      case "run":
        await ws.act("job-run", `Started ${intent.name}`, () => api(AutomationService).runScheduledJob({ projectId, jobId: intent.id }));
        return;
      case "invoke": {
        await ws.act("function-invoke", "", async () => {
          const result = await invokeFunction(projectId, intent.id, {});
          const output = (result.stdout || result.stderr).trim().slice(0, 160);
          const verdict = result.status === "success" ? "finished" : result.status === "timeout" ? "timed out" : "failed";
          ws.say(result.status === "success" ? "done" : "failed", `${intent.name} ${verdict} in ${result.duration_ms} ms${output ? `: ${output}` : ""}`, "functions");
        });
        return;
      }
      case "publish":
        await ws.act("event-publish", `Published ${intent.type}`, () =>
          api(AutomationService).publishProjectEvent({ projectId, requestBody: { type: intent.type, data: { source: "line" } } }),
        );
        return;
      case "find": {
        const hits = await find(projectId, intent.text);
        ws.say("done", hits.length ? `${plural(hits.length, "match", "matches")} for "${intent.text}"` : `Nothing here is called "${intent.text}"`);
        for (const hit of hits.slice(0, 12)) ws.say("note", `${hit.name}, in ${hit.where}`, hit.view);
        return setOpen(true);
      }
    }
  }

  return (
    <div class="line" ref={root}>
      <Show when={open()}>
        <div class="line-panel">
          <div class="line-panel-head">
            <h2>The Line</h2>
            <div class="flex items-center gap-1">
              <Button small tone="quiet" onClick={() => setShowHelp((v) => !v)}>{showHelp() ? "Hide commands" : "Commands"}</Button>
              <Show when={ws.log().length > 0}>
                <Button small tone="quiet" onClick={() => { ws.clearLog(); setShowHelp(false); }}>Clear</Button>
              </Show>
              <IconButton label="Close the panel" onClick={() => setOpen(false)}><IconClose /></IconButton>
            </div>
          </div>
          <Show when={showHelp() || ws.log().length === 0}>
            <div class="line-help line-help-box">
              <p>Type what you want. The plan shows up before you press Enter, and nothing typed here can delete.</p>
              <ul>
                <For each={EXAMPLES}>
                  {(example) => (
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setText(example.text);
                          input.focus();
                        }}
                      >
                        {example.text}
                      </button>
                      <span>{example.about}</span>
                    </li>
                  )}
                </For>
              </ul>
            </div>
          </Show>
          <Show when={ws.log().length > 0}>
            <ol class="line-log" ref={scroller} role="log" aria-label="What was asked and what happened">
              <For each={ws.log()}>
                {(entry) => (
                  <li class={`line-entry line-${entry.kind}`}>
                    <time>{entry.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
                    <Show when={entry.view} fallback={<span>{entry.text}</span>}>
                      {(view) => <button type="button" onClick={() => leaveTo(view())}>{entry.text}</button>}
                    </Show>
                  </li>
                )}
              </For>
            </ol>
          </Show>
        </div>
      </Show>
      <form class="line-bar" onSubmit={submit}>
        <input
          ref={input}
          value={text()}
          onInput={(event) => setText(event.currentTarget.value)}
          onFocus={() => {
            setUsed(true);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              recall(event.key === "ArrowUp" ? -1 : 1);
            } else if (event.key === "Escape") {
              setOpen(false);
              input.blur();
            }
          }}
          aria-label="Tell Grille what to do"
          placeholder="Tell Grille what to do"
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          enterkeyhint="go"
        />
        <output class={`line-plan ${reading().problem ? "line-plan-stuck" : ""}`} aria-live="polite">
          <Show when={text().trim()} fallback={<Show when={last()}>{(entry) => <span class={`line-last line-${entry().kind}`}><Decipher text={entry().text} duration={280} /></span>}</Show>}>
            {reading().plan ?? reading().problem}
          </Show>
        </output>
        <Show when={reading().intent} fallback={<kbd class="line-key">Ctrl K</kbd>}>
          <Button tone="primary" type="submit" small>Run</Button>
        </Show>
      </form>
    </div>
  );
}

interface Hit {
  name: string;
  where: string;
  view: ViewType;
}

/** Names only. Contents of documents, files and secrets are not searched. */
async function find(projectId: string, wanted: string): Promise<Hit[]> {
  const places: [ViewType, string, Promise<string[]>][] = [
    ["storage", "Storage", api(StorageService).listBuckets({ projectId }).then((r) => r.items.map((x) => x.name))],
    ["collections", "Collections", api(CollectionsService).listCollections({ projectId }).then((r) => r.items.map((x) => x.name))],
    ["functions", "Functions", api(FunctionsService).listFunctions({ projectId }).then((r) => r.items.map((x) => x.name))],
    ["automation", "Schedules", api(AutomationService).listScheduledJobs({ projectId }).then((r) => r.items.map((x) => x.name))],
    ["agents", "Agents", api(ProjectsService).listApiKeys({ projectId }).then((r) => r.items.map((x) => x.name))],
    ["vault", "Vault", api(SecretsService).listProjectSecrets({ projectId }).then((r) => r.items.map((x) => x.name))],
    ["members", "Members", api(ProjectsService).listProjectMembers({ projectId }).then((r) => r.items.map((x) => `${x.name} (${x.email})`))],
  ];
  const text = wanted.toLowerCase();
  // A viewer may not be allowed to list everything. Search what they can see.
  const found = await Promise.allSettled(places.map(([, , names]) => names));
  return found.flatMap((result, i) =>
    result.status === "fulfilled"
      ? result.value.filter((name) => name.toLowerCase().includes(text)).map((name) => ({ name, where: places[i][1], view: places[i][0] }))
      : [],
  );
}
