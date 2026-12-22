import { CreateFunctionRequest, FunctionsService, type Function as GrilleFunction, type FunctionRun } from "@grille/api-client";
import { For, Show, createEffect, createMemo, createSignal } from "solid-js";
import { api, createFetch } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { formatDate, relative } from "../../lib/format";
import { invokeFunction } from "../../lib/invoke";
import { Button, DeleteButton, Input, Select, Textarea } from "../../ui/controls";
import { IconPlay, IconPlus } from "../../ui/icons";
import { Empty, Failed, Listing, Loading, PageIntro, Plate, Sheet, SheetForm, Table, Tag } from "../../ui/layout";

const STARTER_CODE = `// The payload arrives on stdin and as GRILLE_PAYLOAD.
const input = JSON.parse(await new Response(Bun.stdin.stream()).text() || "{}");
console.log(JSON.stringify({ echo: input }));
`;

const statusTone = (status: string) => (status === "success" ? "ok" : status === "timeout" ? "warn" : "bad");

export function Functions() {
  const ws = useWorkspace();
  const projectId = ws.project()!.id;

  const functions = createFetch(
    () => projectId,
    async (id) => (await api(FunctionsService).listFunctions({ projectId: id })).items,
    { keep: true },
  );

  const [selectedID, setSelectedID] = createSignal<string>();
  const [code, setCode] = createSignal("");
  const [eventPattern, setEventPattern] = createSignal("");
  const [dirty, setDirty] = createSignal(false);
  const [payload, setPayload] = createSignal("{}");
  const [lastRun, setLastRun] = createSignal<FunctionRun>();
  const [inspectRun, setInspectRun] = createSignal<FunctionRun>();

  const [createOpen, setCreateOpen] = createSignal(false);
  const [form, setForm] = createSignal({ name: "", runtime: "bun", event_pattern: "" });

  const selected = createMemo(() => {
    const list = functions.data() ?? [];
    return list.find((fn) => fn.id === selectedID()) ?? list[0];
  });

  const detail = createFetch(
    () => selected()?.id,
    (functionId) => api(FunctionsService).getFunction({ projectId, functionId }),
  );
  const runs = createFetch(
    () => selected()?.id,
    async (functionId) => (await api(FunctionsService).listFunctionRuns({ projectId, functionId, limit: 20 })).items,
    { keep: true },
  );

  createEffect(() => {
    const data = detail.data();
    if (!data) return;
    setCode(data.code);
    setEventPattern(data.function.event_pattern ?? "");
    setDirty(false);
  });

  const create = async () => {
    const f = form();
    const ok = await ws.act("fn-create", `Created function ${f.name.trim()}`, async () => {
      const created = await api(FunctionsService).createFunction({
        projectId,
        requestBody: {
          name: f.name.trim(),
          runtime: f.runtime as CreateFunctionRequest.runtime,
          code: STARTER_CODE,
          event_pattern: f.event_pattern.trim() || undefined,
        },
      });
      setSelectedID(created.id);
    });
    if (!ok) return;
    setCreateOpen(false);
    setForm({ name: "", runtime: "bun", event_pattern: "" });
    await functions.reload();
  };

  const save = async () => {
    const fn = selected();
    if (!fn) return;
    const ok = await ws.act("fn-save", `Saved ${fn.name}`, () =>
      api(FunctionsService).updateFunction({
        projectId,
        functionId: fn.id,
        requestBody: { code: code(), event_pattern: eventPattern().trim() },
      }),
    );
    if (!ok) return;
    setDirty(false);
    await Promise.all([functions.reload(), detail.reload()]);
  };

  const toggleEnabled = async (fn: GrilleFunction) => {
    const ok = await ws.act(`fn-toggle-${fn.id}`, `${fn.enabled ? "Disabled" : "Enabled"} ${fn.name}`, () =>
      api(FunctionsService).updateFunction({
        projectId,
        functionId: fn.id,
        requestBody: { enabled: !fn.enabled },
      }),
    );
    if (ok) await functions.reload();
  };

  const invoke = async () => {
    const fn = selected();
    if (!fn) return;
    let parsed: unknown = {};
    try {
      parsed = JSON.parse(payload() || "{}");
    } catch {
      return void ws.fail("Payload is not valid JSON.");
    }
    await ws.act("fn-invoke", "", async () => {
      const result = await invokeFunction(projectId, fn.id, parsed);
      setLastRun(result);
      ws.say(result.status === "success" ? "done" : "failed", `${fn.name} ${result.status} in ${result.duration_ms} ms`);
    });
    await runs.reload();
  };

  const remove = async (fn: GrilleFunction) => {
    const ok = await ws.act(`fn-del-${fn.id}`, `Deleted ${fn.name}`, () =>
      api(FunctionsService).deleteFunction({ projectId, functionId: fn.id }),
    );
    if (!ok) return;
    if (selectedID() === fn.id) setSelectedID(undefined);
    setLastRun(undefined);
    await functions.reload();
  };

  return (
    <>
      <PageIntro
        actions={
          <Show when={ws.canWrite()}>
            <Button tone="primary" onClick={() => setCreateOpen(true)}><IconPlus />New function</Button>
          </Show>
        }
      >
        JS/TS executed by Bun or Deno (host <code>exec</code> or ephemeral <code>docker</code> sandbox). Trigger manually, from schedules, inbound hooks, or matching domain events.
      </PageIntro>

      <div class="split">
        <Plate title="Functions">
          <Listing from={functions} empty={<Empty title="No functions yet">Create one to run custom code on events or schedules.</Empty>}>
            {(items) => (
              <div class="picker">
                <For each={items()}>
                  {(fn) => (
                    <button
                      type="button"
                      aria-current={fn.id === selected()?.id ? "true" : undefined}
                      onClick={() => {
                        setSelectedID(fn.id);
                        setLastRun(undefined);
                      }}
                    >
                      <span>{fn.name}</span>
                      <Tag tone={fn.enabled ? "ok" : "plain"}>{fn.runtime}</Tag>
                    </button>
                  )}
                </For>
              </div>
            )}
          </Listing>
        </Plate>

        <Show
          when={selected()}
          fallback={
            <Plate>
              <Empty title="Select a function">Choose a function on the left to edit code, invoke it, or inspect run logs.</Empty>
            </Plate>
          }
        >
          {(fn) => (
            <div class="grid gap-4 min-w-0">
              <Plate
                title={
                  <span class="flex items-center gap-2 flex-wrap">
                    {fn().name}
                    <Tag>{fn().runtime}</Tag>
                    <Tag tone={fn().enabled ? "ok" : "plain"}>{fn().enabled ? "enabled" : "disabled"}</Tag>
                    <Show when={fn().event_pattern}><Tag tone="warn">on {fn().event_pattern}</Tag></Show>
                  </span>
                }
                actions={
                  <Show when={ws.canWrite()}>
                    <Button small busy={ws.busy(`fn-toggle-${fn().id}`)} onClick={() => void toggleEnabled(fn())}>
                      {fn().enabled ? "Disable" : "Enable"}
                    </Button>
                    <Button small disabled={!dirty()} busy={ws.busy("fn-save")} onClick={() => void save()}>Save</Button>
                    <Button small tone="primary" disabled={!fn().enabled} busy={ws.busy("fn-invoke")} onClick={() => void invoke()}>
                      <IconPlay />
                      Invoke
                    </Button>
                    <DeleteButton label={`Delete ${fn().name}`} onConfirm={() => void remove(fn())} />
                  </Show>
                }
              >
                <div class="plate-body grid gap-4">
                  <Show when={ws.failure()}><Failed text={ws.failure()} /></Show>
                  <Show when={detail.error()}><Failed text={detail.error()} retry={detail.reload} /></Show>
                  <Show when={detail.data()} fallback={<Loading rows={5} />}>
                    <Input
                      label="Event trigger (optional)"
                      class="code"
                      placeholder="document.* or custom.* or *"
                      hint="Payload arrives on stdin as { event, project_id, occurred_at, data }."
                      disabled={!ws.canWrite()}
                      value={eventPattern()}
                      onInput={(e) => {
                        setEventPattern(e.currentTarget.value);
                        setDirty(true);
                      }}
                    />
                    <div class="code-split">
                      <Textarea
                        label="Code"
                        class="code"
                        rows={15}
                        spellcheck={false}
                        disabled={!ws.canWrite()}
                        value={code()}
                        onInput={(e) => {
                          setCode(e.currentTarget.value);
                          setDirty(true);
                        }}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
                            e.preventDefault();
                            if (ws.canWrite() && dirty()) void save();
                          }
                        }}
                      />
                      <div class="grid gap-3 min-w-0">
                        <Textarea
                          label="Payload (JSON)"
                          class="code"
                          rows={6}
                          spellcheck={false}
                          disabled={!ws.canWrite()}
                          value={payload()}
                          onInput={(e) => setPayload(e.currentTarget.value)}
                        />
                        <Show when={lastRun()}>
                          {(run) => (
                            <div class="grid gap-2">
                              <div class="flex items-center gap-2 flex-wrap">
                                <Tag tone={statusTone(run().status)}>{run().status}</Tag>
                                <span class="hint mono">{run().duration_ms} ms{run().exit_code != null ? ` - exit ${run().exit_code}` : ""}</span>
                              </div>
                              <Show when={run().stdout}><pre class="block">{run().stdout}</pre></Show>
                              <Show when={run().stderr}><pre class="block" style="box-shadow:inset 3px 0 0 var(--alarm)">{run().stderr}</pre></Show>
                            </div>
                          )}
                        </Show>
                      </div>
                    </div>
                  </Show>
                </div>
              </Plate>

              <Plate title="Recent runs" note="Click any run to inspect stdout and stderr.">
                <Listing from={runs} empty={<Empty title="No runs yet">Invoke this function or attach it to a schedule, hook, or event.</Empty>}>
                  {(items) => (
                    <Table label="Function runs" columns={["Status", "Trigger", "Duration", "Exit", "When"]}>
                      <For each={items()}>
                        {(run) => (
                          <tr class="pick" onClick={() => setInspectRun(run)}>
                            <td><Tag tone={statusTone(run.status)}>{run.status}</Tag></td>
                            <td data-label="Trigger"><Tag>{run.trigger}</Tag></td>
                            <td class="mono soft" data-label="Duration">{run.duration_ms} ms</td>
                            <td class="mono soft" data-label="Exit">{run.exit_code ?? "-"}</td>
                            <td class="soft" data-label="When" title={formatDate(run.created_at)}>{relative(run.created_at)}</td>
                          </tr>
                        )}
                      </For>
                    </Table>
                  )}
                </Listing>
              </Plate>
            </div>
          )}
        </Show>
      </div>

      <Sheet open={createOpen()} onClose={() => setCreateOpen(false)} title="New function" note="Starts from a stdin-echo template.">
        <SheetForm submit="Create function" busy={ws.busy("fn-create")} disabled={!form().name.trim()} onSubmit={() => void create()} onCancel={() => setCreateOpen(false)}>
          <Input label="Name" class="code" placeholder="resize-image" required value={form().name} onInput={(e) => setForm((f) => ({ ...f, name: e.currentTarget.value }))} />
          <Select label="Runtime" value={form().runtime} options={["bun", "deno"]} onPick={(runtime) => setForm((f) => ({ ...f, runtime }))} />
          <Input label="Event trigger (optional)" class="code" placeholder="document.*" value={form().event_pattern} onInput={(e) => setForm((f) => ({ ...f, event_pattern: e.currentTarget.value }))} />
        </SheetForm>
      </Sheet>

      <Sheet open={!!inspectRun()} onClose={() => setInspectRun(undefined)} title="Run output" wide>
        <Show when={inspectRun()}>
          {(run) => (
            <div class="grid gap-3">
              <div class="flex items-center gap-2 flex-wrap">
                <Tag tone={statusTone(run().status)}>{run().status}</Tag>
                <Tag>{run().trigger}</Tag>
                <span class="hint mono">{run().duration_ms} ms - {formatDate(run().created_at)}</span>
              </div>
              <Show when={run().stdout}>
                <h3 class="text-[0.8125rem] font-semibold">stdout</h3>
                <pre class="block">{run().stdout}</pre>
              </Show>
              <Show when={run().stderr}>
                <h3 class="text-[0.8125rem] font-semibold">stderr</h3>
                <pre class="block" style="box-shadow:inset 3px 0 0 var(--alarm)">{run().stderr}</pre>
              </Show>
              <Show when={!run().stdout && !run().stderr}>
                <p class="soft">No output captured.</p>
              </Show>
            </div>
          )}
        </Show>
      </Sheet>
    </>
  );
}
