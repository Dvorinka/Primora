import { TelemetryService, type TelemetryEvent } from "@grille/api-client";
import { For, Show, createEffect, createMemo, createSignal } from "solid-js";
import { api, createFetch, createStream, demo } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { formatDate, plural, relative } from "../../lib/format";
import { Button, Choice, CopyButton, DeleteButton } from "../../ui/controls";
import { IconRefresh } from "../../ui/icons";
import { Empty, Failed, Listing, Loading, PageIntro, Plate, Sheet, Table, Tag } from "../../ui/layout";

type Tab = "health" | "issues" | "events" | "metrics" | "integrate";
type Window = "1h" | "24h" | "7d" | "30d";

const sevTone = (s?: string) => (s === "error" || s === "fatal" ? "bad" : s === "warn" || s === "warning" ? "warn" : "plain");
const statusTone = (s?: string) => (s === "up" ? "ok" : s === "down" ? "bad" : s === "degraded" ? "warn" : "plain");

const SNIPPET_WEB = `import { createGrilleClient } from "@grille/client";

const grille = createGrilleClient({
  endpoint: window.location.origin,
  key: "prm_...",
  component: "web",
  kind: "frontend",
});

grille.installAuto();
grille.captureMetric({ name: "app.start.ms", value: performance.now() });`;

const SNIPPET_NODE = `import { createGrilleClient } from "@grille/client";

const grille = createGrilleClient({
  endpoint: "https://grille.example.com",
  key: process.env.GRILLE_API_KEY!,
  component: "api",
  kind: "backend",
});

setInterval(() => grille.heartbeat("up"), 30_000);
process.on("uncaughtException", (err) => grille.captureError(err));`;

const SNIPPET_CURL = `curl -X POST "$ORIGIN/api/v1/ingest" \\
  -H "Content-Type: application/json" \\
  -H "X-Grille-Key: $GRILLE_API_KEY" \\
  -d '{"events":[{"type":"event","component":"cli","message":"deploy.done","payload":{"sha":"abc123"}}]}'`;

export function Telemetry() {
  const ws = useWorkspace();
  const projectId = ws.project()!.id;

  const [tab, setTab] = createSignal<Tab>("health");
  const [windowSel, setWindowSel] = createSignal<Window>("24h");
  const [typeFilter, setTypeFilter] = createSignal("");
  const [fpFilter, setFpFilter] = createSignal("");
  const [metricName, setMetricName] = createSignal("");
  const [liveEvents, setLiveEvents] = createSignal<TelemetryEvent[]>([]);
  const [detail, setDetail] = createSignal<TelemetryEvent>();

  const stats = createFetch(
    () => ({ projectId, window: windowSel() }),
    ({ projectId, window }) => api(TelemetryService).getTelemetryStats({ projectId, window }),
    { keep: true },
  );
  const issues = createFetch(
    () => projectId,
    async (id) => (await api(TelemetryService).listTelemetryIssues({ projectId: id })).items,
    { keep: true },
  );
  const eventsPage = createFetch(
    () => ({ projectId, type: typeFilter(), fp: fpFilter() }),
    async ({ projectId, type, fp }) => {
      setLiveEvents([]);
      return (
        await api(TelemetryService).listTelemetryEvents({
          projectId,
          type: (type || undefined) as "error" | "metric" | "log" | "heartbeat" | "event" | undefined,
          fingerprint: fp || undefined,
          limit: 100,
        })
      ).items;
    },
    { keep: true },
  );

  createEffect(() => {
    const names = stats.data()?.metric_names ?? [];
    if (!metricName() && names.length > 0) setMetricName(names[0]);
  });

  const metricSeries = createFetch(
    () => (metricName() ? { projectId, name: metricName(), window: windowSel() } : undefined),
    async ({ projectId, name, window }) =>
      (await api(TelemetryService).getTelemetryMetricSeries({ projectId, name, window })).items,
    { keep: true },
  );

  const live = createStream<TelemetryEvent>(
    () => (!demo ? `/projects/${projectId}/telemetry/stream` : undefined),
    (ev) => {
      if ((typeFilter() && ev.type !== typeFilter()) || (fpFilter() && ev.fingerprint !== fpFilter())) return;
      setLiveEvents((prev) => [ev, ...prev].slice(0, 100));
    },
  );

  const combinedEvents = createMemo(() => [...liveEvents(), ...(eventsPage.data() ?? [])].slice(0, 150));

  const typeCounts = createMemo(() => {
    const totals: Record<string, number> = {};
    for (const bucket of stats.data()?.series ?? []) {
      for (const [key, val] of Object.entries(bucket.counts ?? {})) totals[key] = (totals[key] ?? 0) + val;
    }
    return Object.entries(totals).sort((a, b) => b[1] - a[1]);
  });

  const maxBucket = createMemo(() =>
    Math.max(1, ...(stats.data()?.series ?? []).map((b) => Object.values(b.counts ?? {}).reduce((a, n) => a + n, 0))),
  );
  const maxMetric = createMemo(() => Math.max(1, ...(metricSeries.data() ?? []).map((p) => p.max ?? p.p95 ?? p.avg ?? 0)));

  const refresh = () => Promise.all([stats.reload(), issues.reload(), eventsPage.reload(), metricSeries.reload()]);

  const removeComponent = async (componentId: string, name: string) => {
    const ok = await ws.act(`cmp-del-${componentId}`, `Removed component ${name}`, () =>
      api(TelemetryService).deleteTelemetryComponent({ projectId, componentId }),
    );
    if (ok) await stats.reload();
  };

  return (
    <>
      <PageIntro
        actions={
          <>
            <span class="flex items-center gap-2 text-sm soft">
              <span class="live-dot" data-live={live() ? "" : undefined} aria-hidden="true" />
              {live() ? "Live" : demo ? "Demo data" : "Connecting"}
            </span>
            <Choice
              label="Time window"
              value={windowSel()}
              options={[
                { value: "1h", label: "1h" },
                { value: "24h", label: "24h" },
                { value: "7d", label: "7d" },
                { value: "30d", label: "30d" },
              ]}
              onPick={setWindowSel}
            />
            <Button onClick={() => void refresh()}><IconRefresh />Refresh</Button>
          </>
        }
      >
        Errors, metrics, logs, and heartbeats ingested with an <code>ingest</code> or <code>write</code> key.
      </PageIntro>

      <Choice
        tabs
        label="Telemetry views"
        value={tab()}
        options={[
          { value: "health", label: "Health" },
          { value: "issues", label: "Issues", count: issues.data()?.length },
          { value: "events", label: "Events", count: combinedEvents().length },
          { value: "metrics", label: "Metrics", count: stats.data()?.metric_names?.length },
          { value: "integrate", label: "Integrate" },
        ]}
        onPick={setTab}
      />

      <Show when={stats.error()}><Failed text={stats.error()} retry={stats.reload} /></Show>

      <Show when={tab() === "health"}>
        <Plate title={`Last ${windowSel()}`}>
          <Show when={stats.data()} fallback={<Loading rows={3} />}>
            {(s) => (
              <>
                <div class="plate-body">
                  <dl class="facts">
                    <div><dt>Errors</dt><dd>{s().errors.toLocaleString()}</dd></div>
                    <div><dt>Events</dt><dd>{s().events.toLocaleString()}</dd></div>
                    <div><dt>Metrics</dt><dd>{s().metrics.toLocaleString()}</dd></div>
                    <div><dt>Components</dt><dd>{s().components.length.toLocaleString()}</dd></div>
                  </dl>
                </div>
                <div class="chart" role="img" aria-label="Telemetry event volume">
                  <For each={s().series}>
                    {(bucket) => {
                      const total = () => Object.values(bucket.counts ?? {}).reduce((a, n) => a + n, 0);
                      const errors = () => bucket.counts?.error ?? 0;
                      return (
                        <div title={`${formatDate(bucket.ts)}: ${plural(total(), "event")}, ${plural(errors(), "error")}`}>
                          <i data-bad={errors() > 0 ? "" : undefined} style={{ height: `${Math.max(3, (total() / maxBucket()) * 100)}%` }} />
                        </div>
                      );
                    }}
                  </For>
                </div>
                <div class="legend">
                  <span><i style="background:var(--soft)" />All events</span>
                  <span><i style="background:var(--alarm)" />Buckets with errors</span>
                  <For each={typeCounts()}>{([type, count]) => <span class="mono">{type}: {count}</span>}</For>
                </div>
              </>
            )}
          </Show>
        </Plate>

        <Plate title="Components" note="Auto-registered when their first event arrives.">
          <Show when={stats.data()} fallback={<Loading rows={3} />}>
            {(s) => (
              <Show
                when={s().components.length > 0}
                fallback={<Empty title="No components yet">Send an event with a component field to register one.</Empty>}
              >
                <Table label="Components" columns={["Name", "Kind", "Status", "Errors 24h", "Events 24h", "Last seen", ""]}>
                  <For each={s().components}>
                    {(cmp) => (
                      <tr>
                        <td class="mono name">{cmp.name}</td>
                        <td data-label="Kind"><Tag>{cmp.kind}</Tag></td>
                        <td data-label="Status"><Tag tone={statusTone(cmp.last_status)}>{cmp.last_status || "unknown"}</Tag></td>
                        <td class="mono" data-label="Errors 24h">{cmp.errors_24h}</td>
                        <td class="mono soft" data-label="Events 24h">{cmp.events_24h}</td>
                        <td class="soft" data-label="Last seen" title={formatDate(cmp.last_seen_at)}>{relative(cmp.last_seen_at)}</td>
                        <td class="act">
                          <Show when={ws.canWrite()}>
                            <DeleteButton label={`Delete ${cmp.name}`} onConfirm={() => void removeComponent(cmp.id, cmp.name)} />
                          </Show>
                        </td>
                      </tr>
                    )}
                  </For>
                </Table>
              </Show>
            )}
          </Show>
        </Plate>
      </Show>

      <Show when={tab() === "issues"}>
        <Plate title="Grouped errors" note="Errors with the same fingerprint stack together.">
          <Listing from={issues} empty={<Empty title="No error groups">No errors reported in the last 30 days.</Empty>}>
            {(items) => (
              <Table label="Issues" columns={["Error", "Component", "Count", "Severity", "Last seen", ""]}>
                <For each={items()}>
                  {(issue) => (
                    <tr>
                      <td class="name" style="max-width:26rem">{issue.message || "Error without message"}</td>
                      <td class="mono soft" data-label="Component">{issue.component_name || "-"}</td>
                      <td class="mono" data-label="Count">{issue.count}</td>
                      <td data-label="Severity"><Tag tone={sevTone(issue.severity)}>{issue.severity}</Tag></td>
                      <td class="soft" data-label="Last seen" title={formatDate(issue.last_seen)}>{relative(issue.last_seen)}</td>
                      <td class="act">
                        <Button
                          small
                          onClick={() => {
                            setFpFilter(issue.fingerprint);
                            setTab("events");
                          }}
                        >
                          Events
                        </Button>
                      </td>
                    </tr>
                  )}
                </For>
              </Table>
            )}
          </Listing>
        </Plate>
      </Show>

      <Show when={tab() === "events"}>
        <Plate title="Events" note="Click any row to view its payload and stack trace.">
          <div class="toolbar">
            <Choice
              label="Event type"
              value={typeFilter()}
              options={[
                { value: "", label: "All" },
                { value: "error", label: "error" },
                { value: "metric", label: "metric" },
                { value: "log", label: "log" },
                { value: "heartbeat", label: "heartbeat" },
                { value: "event", label: "event" },
              ]}
              onPick={setTypeFilter}
            />
            <Show when={fpFilter()}>
              <Button small onClick={() => setFpFilter("")}>Clear fingerprint {fpFilter().slice(0, 8)}</Button>
            </Show>
          </div>
          <Show when={!eventsPage.error()} fallback={<div class="plate-body"><Failed text={eventsPage.error()} retry={eventsPage.reload} /></div>}>
            <Show when={eventsPage.data()} fallback={<Loading rows={4} />}>
              <Show when={combinedEvents().length > 0} fallback={<Empty title="No matching events">Send telemetry or clear the active filters.</Empty>}>
                <Table label="Telemetry events" columns={["Type", "Severity", "Message", "Component", "When"]}>
                  <For each={combinedEvents()}>
                    {(ev) => (
                      <tr class="pick" onClick={() => setDetail(ev)}>
                        <td><Tag tone={ev.type === "error" ? "bad" : "plain"}>{ev.type}</Tag></td>
                        <td data-label="Severity"><Tag tone={sevTone(ev.severity)}>{ev.severity}</Tag></td>
                        <td class="name" data-label="Message" style="max-width:24rem">
                          {ev.message || <span class="mono soft">{ev.payload?.name ? `${ev.payload.name} = ${ev.payload.value}` : JSON.stringify(ev.payload)}</span>}
                        </td>
                        <td class="mono soft" data-label="Component">{ev.component_name || "-"}</td>
                        <td class="soft" data-label="When" title={formatDate(ev.ts)}>{relative(ev.ts)}</td>
                      </tr>
                    )}
                  </For>
                </Table>
              </Show>
            </Show>
          </Show>
        </Plate>
      </Show>

      <Show when={tab() === "metrics"}>
        <Plate title="Metric series" note={`Aggregated across ${windowSel()}.`}>
          <Show
            when={(stats.data()?.metric_names ?? []).length > 0}
            fallback={<Empty title="No metrics yet">Send type "metric" events with numeric payload values.</Empty>}
          >
            <div class="plate-body pb-2">
              <Choice
                label="Metric name"
                value={metricName()}
                options={(stats.data()?.metric_names ?? []).map((name) => ({ value: name, label: name }))}
                onPick={setMetricName}
              />
            </div>
            <Show when={metricSeries.data()?.length}>
              <div class="metric-bars" role="img" aria-label={`Metric series for ${metricName()}`}>
                <For each={metricSeries.data() ?? []}>
                  {(point) => (
                    <div title={`${formatDate(point.ts)}: p50 ${point.p50?.toFixed(1)}, p95 ${point.p95?.toFixed(1)}, max ${point.max?.toFixed(1)}`}>
                      <i data-p95="" style={{ height: `${Math.max(2, ((point.p95 ?? 0) / maxMetric()) * 60)}%` }} />
                      <i style={{ height: `${Math.max(2, ((point.avg ?? 0) / maxMetric()) * 40)}%` }} />
                    </div>
                  )}
                </For>
              </div>
              <div class="legend">
                <span><i style="background:var(--lamp)" />p95</span>
                <span><i style="background:var(--soft)" />avg</span>
              </div>
            </Show>
            <Listing from={metricSeries} empty={<Empty title="No data points">No samples recorded for this metric in the selected window.</Empty>}>
              {(items) => (
                <Table label="Metric buckets" columns={["Bucket", "Avg", "p50", "p95", "Max", "Count"]}>
                  <For each={items()}>
                    {(point) => (
                      <tr>
                        <td class="soft">{formatDate(point.ts)}</td>
                        <td class="mono" data-label="Avg">{point.avg?.toFixed(1) ?? "-"}</td>
                        <td class="mono" data-label="p50">{point.p50?.toFixed(1) ?? "-"}</td>
                        <td class="mono" data-label="p95">{point.p95?.toFixed(1) ?? "-"}</td>
                        <td class="mono" data-label="Max">{point.max?.toFixed(1) ?? "-"}</td>
                        <td class="mono soft" data-label="Count">{point.count}</td>
                      </tr>
                    )}
                  </For>
                </Table>
              )}
            </Listing>
          </Show>
        </Plate>
      </Show>

      <Show when={tab() === "integrate"}>
        <Plate
          title="Send telemetry"
          note="Use an ingest or write key in the X-Grille-Key header. Batches up to 500 events are accepted."
          actions={<Button small tone="primary" onClick={() => ws.go("agents")}>Cut an ingest key</Button>}
        >
          <div class="plate-body halves">
            <Snippet title="Web / browser" code={SNIPPET_WEB} />
            <Snippet title="Node / server" code={SNIPPET_NODE} />
            <Snippet title="cURL" code={SNIPPET_CURL} />
          </div>
        </Plate>
      </Show>

      <Sheet open={!!detail()} onClose={() => setDetail(undefined)} title={detail()?.message || detail()?.type || "Event"} wide>
        <Show when={detail()}>
          {(ev) => (
            <div class="grid gap-3">
              <div class="flex items-center gap-2 flex-wrap">
                <Tag tone={ev().type === "error" ? "bad" : "plain"}>{ev().type}</Tag>
                <Tag tone={sevTone(ev().severity)}>{ev().severity}</Tag>
                <Show when={ev().component_name}><Tag>{ev().component_name}</Tag></Show>
                <Show when={ev().fingerprint}><Tag>fp {ev().fingerprint!.slice(0, 8)}</Tag></Show>
              </div>
              <p class="hint">{formatDate(ev().ts)}</p>
              <pre class="block">{JSON.stringify(ev().payload ?? {}, null, 2)}</pre>
            </div>
          )}
        </Show>
      </Sheet>
    </>
  );
}

function Snippet(props: { title: string; code: string }) {
  return (
    <div class="grid gap-2 min-w-0">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-[0.8125rem] font-semibold">{props.title}</h3>
        <CopyButton text={props.code} label={`Copy ${props.title} snippet`} />
      </div>
      <pre class="block" tabindex="0">{props.code}</pre>
    </div>
  );
}
