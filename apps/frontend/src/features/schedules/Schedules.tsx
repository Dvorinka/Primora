import {
  AutomationService,
  FunctionsService,
  type ScheduledJob,
  type ScheduledJobRun,
} from "@grille/api-client";
import { For, Show, createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import { api, createFetch, createStream, demo } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { Decipher } from "../../cipher/Decipher";
import { formatDate, relative } from "../../lib/format";
import { describeSchedule, scheduleError } from "../../lib/schedule";
import { Button, Check, Choice, CopyButton, DeleteButton, IconButton, Input, Select, Textarea } from "../../ui/controls";
import { IconChevron, IconEdit, IconPlay, IconPlus, IconRefresh } from "../../ui/icons";
import { Empty, Listing, PageIntro, Plate, Sheet, SheetForm, Table, Tag } from "../../ui/layout";
import { SchedulePicker } from "./SchedulePicker";

type Tab = "schedules" | "events";

interface RealtimeEvent {
  type: string;
  occurred_at: string;
  data: Record<string, unknown>;
}

const DEMO_EVENT_TYPES = ["document.created", "object.created", "job.run", "deploy.marker", "issue.created"];
const BLANK_JOB = { name: "", schedule: "0 3 * * *", url: "", payload: "", secret: "", enabled: true, target: "url" as "url" | "function", function_id: "" };
const statusTone = (status?: string | null) =>
  status === "success" ? "ok" : status === "failed" ? "bad" : status === "running" ? "warn" : "plain";
const eventTone = (type: string) =>
  type === "issue.created" || type === "alert.fired" ? "bad" : type === "job.run" ? "warn" : type.startsWith("object.") || type === "alert.resolved" ? "ok" : "plain";

export function Schedules() {
  const ws = useWorkspace();
  const projectId = ws.project()!.id;

  const [tab, setTab] = createSignal<Tab>("schedules");
  const [expandedJob, setExpandedJob] = createSignal<string>();
  const [runs, setRuns] = createSignal<Record<string, ScheduledJobRun[]>>({});
  const [formOpen, setFormOpen] = createSignal(false);
  const [editing, setEditing] = createSignal<ScheduledJob>();
  const [form, setForm] = createSignal(BLANK_JOB);
  const [createdSecret, setCreatedSecret] = createSignal("");

  const [events, setEvents] = createSignal<RealtimeEvent[]>([]);
  const [paused, setPaused] = createSignal(false);
  const [demoLive, setDemoLive] = createSignal(false);
  const [online, setOnline] = createSignal<number>();
  const [typeFilter, setTypeFilter] = createSignal("");
  const [detailEvent, setDetailEvent] = createSignal<RealtimeEvent>();
  const [publishOpen, setPublishOpen] = createSignal(false);
  const [pubForm, setPubForm] = createSignal({ type: "custom.ping", data: '{"source":"console"}' });

  const jobs = createFetch(
    () => projectId,
    async (id) => (await api(AutomationService).listScheduledJobs({ projectId: id })).items,
    { keep: true },
  );
  const functions = createFetch(
    () => projectId,
    async (id) => (await api(FunctionsService).listFunctions({ projectId: id })).items,
    { keep: true },
  );
  const presence = createFetch(
    () => (tab() === "events" ? projectId : undefined),
    (id) => api(AutomationService).getRealtimePresence({ projectId: id }),
  );
  createEffect(() => {
    const count = presence.data()?.online;
    if (typeof count === "number") setOnline(count);
  });

  const pushEvent = (ev: RealtimeEvent) => {
    if (ev.type === "presence.update" && typeof ev.data?.online === "number") {
      setOnline(ev.data.online);
      return;
    }
    if (!paused()) setEvents((prev) => [ev, ...prev].slice(0, 200));
  };

  const sseLive = createStream<RealtimeEvent>(
    () => (tab() === "events" && !demo ? `/projects/${projectId}/realtime/stream` : undefined),
    pushEvent,
  );
  const isLive = () => (demo ? demoLive() : sseLive());

  createEffect(() => {
    if (!demo || tab() !== "events") return;
    setDemoLive(true);
    let i = 0;
    const seed: RealtimeEvent = {
      type: "presence.update",
      occurred_at: new Date().toISOString(),
      data: { online: 3 },
    };
    pushEvent(seed);
    const timer = setInterval(() => {
      const type = DEMO_EVENT_TYPES[i++ % DEMO_EVENT_TYPES.length];
      const data: Record<string, unknown> =
        type === "job.run"
          ? { job_name: "nightly-rollup", status: "success", duration_ms: 42 + i }
          : type.startsWith("document.")
            ? { collection_id: "col-1", document_id: `doc-${i}`, title: `Note ${i}` }
            : type.startsWith("object.")
              ? { bucket_id: "bucket-1", object_key: `uploads/file-${i}.png`, size_bytes: 4096 * i }
              : type === "issue.created"
                ? { fingerprint: `fp-${i}`, message: "TypeError: demo failure", severity: "error" }
                : { version: `0.8.${i}`, environment: "production" };
      pushEvent({ type, occurred_at: new Date().toISOString(), data });
    }, 2600);
    onCleanup(() => {
      clearInterval(timer);
      setDemoLive(false);
    });
  });

  const loadRuns = async (jobID: string) => {
    try {
      const res = await api(AutomationService).listScheduledJobRuns({ projectId, jobId: jobID, limit: 50 });
      setRuns((all) => ({ ...all, [jobID]: res.items }));
    } catch {
      // Leave previous runs visible.
    }
  };

  const toggleRuns = (jobID: string) => {
    if (expandedJob() === jobID) return void setExpandedJob(undefined);
    setExpandedJob(jobID);
    void loadRuns(jobID);
  };

  const openCreate = () => {
    setEditing(undefined);
    setForm(BLANK_JOB);
    setFormOpen(true);
  };

  const openEdit = (job: ScheduledJob) => {
    setEditing(job);
    setForm({
      name: job.name,
      schedule: job.schedule,
      url: job.function_id ? "" : job.url,
      payload: job.payload && Object.keys(job.payload).length ? JSON.stringify(job.payload, null, 2) : "",
      secret: "",
      enabled: job.enabled,
      target: job.function_id ? "function" : "url",
      function_id: job.function_id ?? "",
    });
    setFormOpen(true);
  };

  const saveJob = async () => {
    const f = form();
    let payload: Record<string, unknown> | undefined;
    if (f.payload.trim()) {
      try {
        payload = JSON.parse(f.payload) as Record<string, unknown>;
      } catch {
        return void ws.fail("Payload must be valid JSON.");
      }
    }
    const problem = scheduleError(f.schedule);
    if (problem) return void ws.fail(problem);
    if (f.target === "function" && !f.function_id) return void ws.fail("Choose a function to run.");
    if (f.target === "url" && !f.url.trim()) return void ws.fail("Enter a target URL.");

    const current = editing();
    if (current) {
      const ok = await ws.act("job-save", `Updated ${f.name.trim()}`, () =>
        api(AutomationService).updateScheduledJob({
          projectId,
          jobId: current.id,
          requestBody: {
            name: f.name.trim(),
            schedule: f.schedule.trim(),
            url: f.target === "url" ? f.url.trim() : undefined,
            function_id: f.target === "function" ? f.function_id : "",
            secret: f.secret.trim() || undefined,
            payload: payload ?? {},
            enabled: f.enabled,
          },
        }),
      );
      if (!ok) return;
    } else {
      const ok = await ws.act("job-save", `Created schedule ${f.name.trim()}`, async () => {
        const created = await api(AutomationService).createScheduledJob({
          projectId,
          requestBody: {
            name: f.name.trim(),
            schedule: f.schedule.trim(),
            url: f.target === "url" ? f.url.trim() : undefined,
            function_id: f.target === "function" ? f.function_id : undefined,
            secret: f.secret.trim() || undefined,
            payload,
            enabled: f.enabled,
          },
        });
        if (created.secret) setCreatedSecret(created.secret);
      });
      if (!ok) return;
    }
    setFormOpen(false);
    setEditing(undefined);
    setForm(BLANK_JOB);
    await jobs.reload();
  };

  const toggleEnabled = async (job: ScheduledJob) => {
    const ok = await ws.act(`job-toggle-${job.id}`, `${job.enabled ? "Paused" : "Enabled"} ${job.name}`, () =>
      api(AutomationService).updateScheduledJob({
        projectId,
        jobId: job.id,
        requestBody: { enabled: !job.enabled },
      }),
    );
    if (ok) await jobs.reload();
  };

  const runNow = async (job: ScheduledJob) => {
    const ok = await ws.act(`job-run-${job.id}`, `Started ${job.name}`, () =>
      api(AutomationService).runScheduledJob({ projectId, jobId: job.id }),
    );
    if (ok) {
      await jobs.reload();
      if (expandedJob() === job.id) await loadRuns(job.id);
    }
  };

  const removeJob = async (job: ScheduledJob) => {
    const ok = await ws.act(`job-del-${job.id}`, `Deleted ${job.name}`, () =>
      api(AutomationService).deleteScheduledJob({ projectId, jobId: job.id }),
    );
    if (ok) await jobs.reload();
  };

  const publishCustom = async () => {
    const type = pubForm().type.trim();
    if (!type.startsWith("custom.")) return void ws.fail("Event type must start with custom.");
    let data: Record<string, unknown> = {};
    try {
      const parsed: unknown = JSON.parse(pubForm().data || "{}");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return void ws.fail("Event data must be a JSON object.");
      }
      data = parsed as Record<string, unknown>;
    } catch {
      return void ws.fail("Event data is not valid JSON.");
    }
    const ok = await ws.act("ev-publish", `Published ${type}`, () =>
      api(AutomationService).publishProjectEvent({ projectId, requestBody: { type, data } }),
    );
    if (!ok) return;
    pushEvent({ type, occurred_at: new Date().toISOString(), data });
    setPublishOpen(false);
  };

  const fnName = (id?: string | null) => (functions.data() ?? []).find((f) => f.id === id)?.name ?? "function";
  const eventTypes = createMemo(() => [...new Set(events().map((e) => e.type))]);
  const filteredEvents = createMemo(() => (typeFilter() ? events().filter((e) => e.type === typeFilter()) : events()));

  return (
    <>
      <PageIntro
        actions={
          <>
            <Button onClick={() => void jobs.reload()}><IconRefresh />Refresh</Button>
            <Show when={tab() === "schedules" && ws.canWrite()}>
              <Button tone="primary" onClick={openCreate}><IconPlus />New schedule</Button>
            </Show>
            <Show when={tab() === "events" && ws.canWrite()}>
              <Button tone="primary" onClick={() => setPublishOpen(true)}><IconPlus />Publish event</Button>
            </Show>
          </>
        }
      >
        Cron-driven jobs signed with <code>X-Grille-Signature</code>, plus the live SSE event stream with online presence counts. Use <code>secret://NAME</code> in payloads to pull sealed vault values at delivery.
      </PageIntro>

      <Show when={createdSecret()}>
        <Plate
          title="Job signing secret - shown once"
          note="Store it to verify X-Grille-Signature on incoming POST requests."
          actions={
            <>
              <CopyButton text={createdSecret()} label="Copy signing secret">Copy</CopyButton>
              <Button small tone="quiet" onClick={() => setCreatedSecret("")}>Dismiss</Button>
            </>
          }
        >
          <div class="plate-body">
            <p class="secret"><Decipher text={createdSecret()} duration={420} /></p>
          </div>
        </Plate>
      </Show>

      <Choice
        tabs
        label="Automation sections"
        value={tab()}
        options={[
          { value: "schedules", label: "Schedules", count: jobs.data()?.length },
          { value: "events", label: "Live events", count: events().length },
        ]}
        onPick={setTab}
      />

      <Show when={tab() === "schedules"}>
        <Plate title="Scheduled jobs">
          <Listing from={jobs} empty={<Empty title="No schedules yet">Add a job to POST a signed webhook or invoke a function on a schedule.</Empty>}>
            {(items) => (
              <Table label="Scheduled jobs" columns={["Name", "Schedule", "Target", "Next run", "Last run", "State", ""]}>
                <For each={items()}>
                  {(job) => (
                    <>
                      <tr>
                        <td class="name">{job.name}</td>
                        <td data-label="Schedule">
                          <Show when={describeSchedule(job.schedule)} fallback={<code class="soft">{job.schedule}</code>}>
                            {(desc) => (
                              <div>
                                <div>{desc()}</div>
                                <code class="soft">{job.schedule}</code>
                              </div>
                            )}
                          </Show>
                        </td>
                        <td
                          class="mono soft"
                          data-label="Target"
                          title={job.function_id ? fnName(job.function_id) : job.url}
                          style="max-width:16rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
                        >
                          {job.function_id ? `fn: ${fnName(job.function_id)}` : job.url}
                        </td>
                        <td class="soft" data-label="Next run" title={formatDate(job.next_run_at)}>{job.enabled ? relative(job.next_run_at) : "-"}</td>
                        <td data-label="Last run">
                          <Show when={job.last_run_at} fallback={<span class="soft">never</span>}>
                            <span class="flex items-center gap-2 flex-wrap">
                              <Tag tone={statusTone(job.last_status)}>{job.last_status ?? "unknown"}</Tag>
                              <span class="soft" title={formatDate(job.last_run_at)}>{relative(job.last_run_at)}</span>
                            </span>
                          </Show>
                        </td>
                        <td data-label="State">
                          <Show when={ws.canWrite()} fallback={<Tag tone={job.enabled ? "ok" : "plain"}>{job.enabled ? "on" : "off"}</Tag>}>
                            <Button small tone={job.enabled ? "plain" : "quiet"} busy={ws.busy(`job-toggle-${job.id}`)} onClick={() => void toggleEnabled(job)}>
                              {job.enabled ? "On" : "Off"}
                            </Button>
                          </Show>
                        </td>
                        <td class="act">
                          <div>
                            <IconButton label={`Runs for ${job.name}`} onClick={() => toggleRuns(job.id)}><IconChevron /></IconButton>
                            <Show when={ws.canWrite()}>
                              <IconButton label={`Edit ${job.name}`} onClick={() => openEdit(job)}><IconEdit /></IconButton>
                              <IconButton label={`Run ${job.name}`} busy={ws.busy(`job-run-${job.id}`)} onClick={() => void runNow(job)}><IconPlay /></IconButton>
                              <DeleteButton label={`Delete ${job.name}`} onConfirm={() => void removeJob(job)} />
                            </Show>
                          </div>
                        </td>
                      </tr>
                      <Show when={expandedJob() === job.id}>
                        <tr>
                          <td colSpan={7} class="inset">
                            <Show
                              when={(runs()[job.id] ?? []).length > 0}
                              fallback={<p class="plate-foot">No runs recorded yet.</p>}
                            >
                              <Table label="Job run history" columns={["Status", "Trigger", "HTTP", "Duration", "Started", "Error"]}>
                                <For each={runs()[job.id] ?? []}>
                                  {(run) => (
                                    <tr>
                                      <td><Tag tone={statusTone(run.status)}>{run.status}</Tag></td>
                                      <td data-label="Trigger"><Tag>{run.triggered_by}</Tag></td>
                                      <td class="mono soft" data-label="HTTP">{run.status_code ?? "-"}</td>
                                      <td class="mono soft" data-label="Duration">{run.duration_ms != null ? `${run.duration_ms} ms` : "-"}</td>
                                      <td class="soft" data-label="Started" title={formatDate(run.started_at)}>{relative(run.started_at)}</td>
                                      <td class="soft" data-label="Error">{run.error || "-"}</td>
                                    </tr>
                                  )}
                                </For>
                              </Table>
                            </Show>
                          </td>
                        </tr>
                      </Show>
                    </>
                  )}
                </For>
              </Table>
            )}
          </Listing>
        </Plate>
      </Show>

      <Show when={tab() === "events"}>
        <Plate
          title={
            <span class="flex items-center gap-2 flex-wrap">
              <span class="live-dot" data-live={isLive() ? "" : undefined} aria-hidden="true" />
              Live event stream
              <Tag tone={isLive() ? "ok" : "plain"}>{isLive() ? "live" : "connecting"}</Tag>
              <Show when={online() !== undefined}>
                <Tag tone="lit">{online()} online</Tag>
              </Show>
            </span>
          }
          actions={
            <>
              <Button small onClick={() => setPaused((v) => !v)}>{paused() ? "Resume" : "Pause"}</Button>
              <Button small tone="quiet" onClick={() => setEvents([])}>Clear</Button>
            </>
          }
        >
          <Show when={eventTypes().length > 1}>
            <div class="plate-body pb-3">
              <Choice
                label="Filter event types"
                value={typeFilter()}
                options={[{ value: "", label: "All" }, ...eventTypes().map((t) => ({ value: t, label: t }))]}
                onPick={setTypeFilter}
              />
            </div>
          </Show>
          <Show
            when={filteredEvents().length > 0}
            fallback={
              <Empty title={isLive() ? "Listening for events" : "Connecting to event stream"}>
                Document writes, uploads, job runs, and published custom events appear here immediately.
              </Empty>
            }
          >
            <Table label="Live events" columns={["Event", "When", "Payload"]}>
              <For each={filteredEvents()}>
                {(ev) => (
                  <tr class="pick" onClick={() => setDetailEvent(ev)}>
                    <td><Tag tone={eventTone(ev.type)}>{ev.type}</Tag></td>
                    <td class="soft" data-label="When">{formatDate(ev.occurred_at)}</td>
                    <td class="mono soft" data-label="Payload" style="max-width:30rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                      {JSON.stringify(ev.data)}
                    </td>
                  </tr>
                )}
              </For>
            </Table>
          </Show>
        </Plate>
      </Show>

      <Sheet open={formOpen()} onClose={() => setFormOpen(false)} title={editing() ? "Edit schedule" : "New schedule"} wide>
        <SheetForm submit={editing() ? "Save schedule" : "Create schedule"} busy={ws.busy("job-save")} onSubmit={() => void saveJob()} onCancel={() => setFormOpen(false)}>
          <Input label="Name" class="code" placeholder="nightly-rollup" required value={form().name} onInput={(e) => setForm((f) => ({ ...f, name: e.currentTarget.value }))} />
          <SchedulePicker value={form().schedule} onChange={(schedule) => setForm((f) => ({ ...f, schedule }))} />
          <div class="field">
            <span class="field-label">Target</span>
            <Choice
              label="Target type"
              value={form().target}
              options={[
                { value: "url", label: "Webhook URL" },
                { value: "function", label: "Function" },
              ]}
              onPick={(target) => setForm((f) => ({ ...f, target }))}
            />
          </div>
          <Show
            when={form().target === "function"}
            fallback={
              <Input
                label="Target URL"
                type="url"
                placeholder="https://api.example.com/jobs/rollup"
                hint="HTTPS for public endpoints; plain HTTP allowed for private self-hosted targets."
                required
                value={form().url}
                onInput={(e) => setForm((f) => ({ ...f, url: e.currentTarget.value }))}
              />
            }
          >
            <Select
              label="Function"
              value={form().function_id}
              options={[
                { value: "", label: "Select a function..." },
                ...(functions.data() ?? []).map((f) => ({ value: f.id, label: `${f.name} (${f.runtime})` })),
              ]}
              onPick={(function_id) => setForm((f) => ({ ...f, function_id }))}
            />
          </Show>
          <Textarea
            label="Payload (optional JSON)"
            class="code"
            rows={4}
            placeholder='{"task":"rollup","token":"secret://API_TOKEN"}'
            hint="Use secret://NAME to resolve project vault values at delivery."
            value={form().payload}
            onInput={(e) => setForm((f) => ({ ...f, payload: e.currentTarget.value }))}
          />
          <Input
            label="Signing secret (optional)"
            placeholder={editing() ? "Leave blank to keep current" : "Generated if left blank"}
            value={form().secret}
            onInput={(e) => setForm((f) => ({ ...f, secret: e.currentTarget.value }))}
          />
          <Check label="Enabled - run automatically on schedule" checked={form().enabled} onChange={(enabled) => setForm((f) => ({ ...f, enabled }))} />
        </SheetForm>
      </Sheet>

      <Sheet open={publishOpen()} onClose={() => setPublishOpen(false)} title="Publish custom event" note="Broadcasts to realtime subscribers, matching webhooks, and event-triggered functions.">
        <SheetForm submit="Publish" busy={ws.busy("ev-publish")} onSubmit={() => void publishCustom()} onCancel={() => setPublishOpen(false)}>
          <Input label="Event type" class="code" placeholder="custom.deployment.note" hint="Must begin with custom." required value={pubForm().type} onInput={(e) => setPubForm((f) => ({ ...f, type: e.currentTarget.value }))} />
          <Textarea label="Data (JSON object)" class="code" rows={6} required value={pubForm().data} onInput={(e) => setPubForm((f) => ({ ...f, data: e.currentTarget.value }))} />
        </SheetForm>
      </Sheet>

      <Sheet open={!!detailEvent()} onClose={() => setDetailEvent(undefined)} title={detailEvent()?.type ?? "Event"}>
        <Show when={detailEvent()}>
          {(ev) => (
            <div class="grid gap-3">
              <div class="flex items-center gap-2">
                <Tag tone={eventTone(ev().type)}>{ev().type}</Tag>
                <span class="hint">{formatDate(ev().occurred_at)}</span>
              </div>
              <pre class="block">{JSON.stringify(ev().data, null, 2)}</pre>
            </div>
          )}
        </Show>
      </Sheet>
    </>
  );
}
