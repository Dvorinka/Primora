import { ProjectsService, type ApiKey } from "@grille/api-client";
import { For, Show, createEffect, createSignal, on } from "solid-js";
import { api, createFetch } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { buildAgentPrompt } from "../../lib/agent-prompt";
import { auditSentence } from "../../lib/audit";
import { formatDate, plural, relative } from "../../lib/format";
import { Button, CopyButton, DeleteButton, Input } from "../../ui/controls";
import { IconPlus } from "../../ui/icons";
import { Empty, Listing, PageIntro, Plate, Sheet, SheetForm, Table } from "../../ui/layout";
import { WindowPicker, Windows } from "./windows";

export function Agents() {
  const ws = useWorkspace();
  const projectId = ws.project()!.id;
  const [cutting, setCutting] = createSignal(false);
  const [settingUp, setSettingUp] = createSignal(false);
  const [showRevoked, setShowRevoked] = createSignal(false);
  const [form, setForm] = createSignal<{ name: string; scope: "ingest" | "read" | "write" | "admin" }>({ name: "", scope: "read" });

  const keys = createFetch(() => projectId, async (id) => (await api(ProjectsService).listApiKeys({ projectId: id })).items, { keep: true });
  const work = createFetch(
    () => projectId,
    async (id) => (await api(ProjectsService).listAuditLogs({ projectId: id, actorType: "api_key", limit: 12 })).items,
    { keep: true },
  );
  createEffect(on(ws.newKey, () => void keys.reload(), { defer: true }));

  const revoked = () => (keys.data() ?? []).filter((key) => key.revoked_at);
  const shown = (list: ApiKey[]) => list.filter((key) => showRevoked() || !key.revoked_at);

  const cut = async () => {
    if (await ws.cutKey(form().name.trim(), [form().scope])) {
      setCutting(false);
      setForm({ name: "", scope: "read" });
    }
  };
  const revoke = async (key: ApiKey) => {
    await ws.act(`key-${key.id}`, `Revoked ${key.name}`, () => api(ProjectsService).revokeApiKey({ projectId, apiKeyId: key.id }));
    await keys.reload();
  };

  return (
    <>
      <PageIntro
        actions={
          <Show when={ws.canAdmin()}>
            <Button onClick={() => setSettingUp(true)}>Set up an agent</Button>
            <Button tone="primary" onClick={() => setCutting(true)}><IconPlus />Cut a key</Button>
          </Show>
        }
      >
        A key is a card with windows in it. Whoever holds one, an agent, a script or a service, sees through those windows and nothing else. Everything they change is signed with its name.
      </PageIntro>

      <Listing
        from={keys}
        empty={
          <Plate>
            <Empty title="No keys yet" action={<Show when={ws.canAdmin()}><Button tone="primary" onClick={() => setCutting(true)}>Cut the first key</Button></Show>}>
              Nothing outside this console can reach the project until you cut one.
            </Empty>
          </Plate>
        }
      >
        {(items) => (
          <div class="keys">
            <For each={shown(items())}>
              {(key) => (
                <article class={`key ${key.revoked_at ? "key-off" : ""}`}>
                  <div class="key-head">
                    <div class="min-w-0">
                      <h3>{key.name}</h3>
                      <code class="soft">{key.prefix}</code>
                    </div>
                    <Show when={!key.revoked_at && ws.canAdmin()}>
                      <DeleteButton label={`Revoke ${key.name}`} disabled={ws.busy(`key-${key.id}`)} onConfirm={() => void revoke(key)} />
                    </Show>
                  </div>
                  <Windows scopes={key.scopes} />
                  <p class="hint" title={formatDate(key.revoked_at ?? key.last_used_at)}>
                    {key.revoked_at ? `Revoked ${relative(key.revoked_at)}` : key.last_used_at ? `Last used ${relative(key.last_used_at)}` : "Not used yet"}
                  </p>
                </article>
              )}
            </For>
          </div>
        )}
      </Listing>
      <Show when={revoked().length > 0}>
        <div>
          <button type="button" class="link" onClick={() => setShowRevoked(!showRevoked())}>
            {showRevoked() ? "Hide revoked keys" : `Show ${plural(revoked().length, "revoked key")}`}
          </button>
        </div>
      </Show>

      <Plate title="What agents changed" note="The latest changes made with a key." actions={<Button small onClick={() => ws.go("audit")}>Open the audit log</Button>}>
        <Listing from={work} empty={<Empty title="No agent has changed anything">Reads are not listed here. Opening a secret is.</Empty>}>
          {(logs) => (
            <Table label="Changes by agents" columns={["Key", "What it did", "When"]}>
              <For each={logs()}>
                {(log) => (
                  <tr>
                    <td class="name">{log.actor_name || "A deleted key"}</td>
                    <td>{auditSentence(log)}</td>
                    <td class="soft" title={formatDate(log.created_at)}>{relative(log.created_at)}</td>
                  </tr>
                )}
              </For>
            </Table>
          )}
        </Listing>
      </Plate>

      <Plate title="Ways in" note="The same key works for all three.">
        <div class="plate-body halves">
          <Way title="MCP server" about="Tools for Claude Code, Cursor and other MCP clients.">{mcpConfig(projectId)}</Way>
          <Way title="Command line" about="For scripts, and for wrapping agents so they never hold a real key.">
            {`grille login --url ${location.origin} --api-key "$GRILLE_API_KEY"\ngrille use --project ${ws.project()!.slug}\ngrille agent --help`}
          </Way>
          <Way title="HTTP" about="The whole API is described in OpenAPI.">
            {`curl ${location.origin}/api/v1/projects/${projectId}/overview \\\n  -H "X-Grille-Key: $GRILLE_API_KEY"`}
          </Way>
        </div>
      </Plate>

      <Sheet open={cutting()} onClose={() => setCutting(false)} title="Cut a key" note="Name it after who will hold it. The name signs everything done with it.">
        <SheetForm submit="Cut the key" busy={ws.busy("key-create")} disabled={!form().name.trim()} onSubmit={() => void cut()} onCancel={() => setCutting(false)}>
          <Input label="Name" placeholder="ci-deploy" required value={form().name} onInput={(e) => setForm((f) => ({ ...f, name: e.currentTarget.value }))} />
          <WindowPicker value={form().scope} onPick={(scope) => setForm((f) => ({ ...f, scope: scope as "ingest" | "read" | "write" | "admin" }))} />
        </SheetForm>
      </Sheet>
      <AgentSetup open={settingUp()} onClose={() => setSettingUp(false)} onCut={() => void keys.reload()} />
    </>
  );
}

function mcpConfig(projectId: string): string {
  const env = { GRILLE_BASE_URL: location.origin, GRILLE_API_KEY: "your key", GRILLE_PROJECT: projectId };
  return JSON.stringify({ mcpServers: { grille: { command: "node", args: ["apps/mcp/dist/server.js"], env } } }, null, 2);
}

function Way(props: { title: string; about: string; children: string }) {
  return (
    <div class="grid gap-2 min-w-0">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h3 class="text-[0.8125rem] font-semibold">{props.title}</h3>
          <p class="hint">{props.about}</p>
        </div>
        <CopyButton text={props.children} label={`Copy the ${props.title} example`} />
      </div>
      <pre class="block" tabindex="0">{props.children}</pre>
    </div>
  );
}

/** Cuts a write key and wraps it in instructions a coding agent can follow. */
function AgentSetup(props: { open: boolean; onClose: () => void; onCut: () => void }) {
  const ws = useWorkspace();
  const [prompt, setPrompt] = createSignal("");
  const close = () => {
    setPrompt("");
    props.onClose();
  };
  const write = () =>
    ws.act("agent-setup", "Cut a key for a new agent and wrote its instructions", async () => {
      const project = ws.project()!;
      const name = `agent-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "")}`;
      const key = await api(ProjectsService).createApiKey({ projectId: project.id, requestBody: { name, scopes: ["write"] } });
      setPrompt(
        buildAgentPrompt({ baseUrl: location.origin, projectId: project.id, projectName: project.name, projectSlug: project.slug, apiKey: key.secret }),
      );
      props.onCut();
    });
  return (
    <Sheet wide open={props.open} onClose={close} title="Set up a coding agent" note="Get instructions you can paste into Claude Code, Cursor or any agent that works in your repository.">
      <Show
        when={prompt()}
        fallback={
          <>
            <p>The agent will add error and uptime reporting to your app, register its databases, and learn how to keep logins in the vault.</p>
            <p>To do that it needs a key with <b>write</b> access. It can change data in {ws.project()!.name}, but it cannot cut keys or manage people. The key is inside the text, so treat the text like a password.</p>
            <div class="sheet-actions">
              <Button tone="quiet" onClick={close}>Cancel</Button>
              <Button tone="primary" busy={ws.busy("agent-setup")} onClick={() => void write()}>Cut a key and write it</Button>
            </div>
          </>
        }
      >
        <pre class="block" tabindex="0" style="max-height: 60dvh">{prompt()}</pre>
        <div class="sheet-actions">
          <Button tone="quiet" onClick={close}>Done</Button>
          <CopyButton tone="primary" text={prompt()} label="Copy the instructions">Copy the instructions</CopyButton>
        </div>
      </Show>
    </Sheet>
  );
}
