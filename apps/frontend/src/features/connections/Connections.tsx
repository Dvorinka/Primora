import {
  AlertsService,
  AutomationService,
  CreateInboundHookRequest,
  CreateIntegrationRequest,
  FunctionsService,
  InboundService,
  IntegrationsService,
  UpsertAlertRuleRequest,
  WebhooksService,
  type AlertRule,
  type Integration,
  type IntegrationAnalytics,
  type Webhook,
  type WebhookDelivery,
} from "@grille/api-client";
import { For, Show, createMemo, createSignal } from "solid-js";
import { api, createFetch } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { Decipher } from "../../cipher/Decipher";
import { formatDate, plural, relative } from "../../lib/format";
import { Button, Choice, CopyButton, DeleteButton, IconButton, Input, Select } from "../../ui/controls";
import { IconChevron, IconPlay, IconPlus, IconRefresh } from "../../ui/icons";
import { Empty, Listing, PageIntro, Plate, Sheet, SheetForm, Table, Tag } from "../../ui/layout";

type Tab = "connectors" | "webhooks" | "alerts" | "inbound";

const WEBHOOK_EVENTS = [
  "issue.created",
  "deploy.marker",
  "webhook.test",
  "job.run",
  "alert.fired",
  "alert.resolved",
  "inbound.received",
  "document.created",
  "document.updated",
  "document.deleted",
  "object.created",
  "object.updated",
  "object.deleted",
] as const;

const statusTone = (s?: string) => (s === "ok" || s === "delivered" ? "ok" : s === "error" || s === "failed" ? "bad" : s === "pending" ? "warn" : "plain");

export function Connections() {
  const ws = useWorkspace();
  const projectId = ws.project()!.id;

  const [tab, setTab] = createSignal<Tab>("connectors");
  const [expandedInt, setExpandedInt] = createSignal<string>();
  const [analytics, setAnalytics] = createSignal<Record<string, IntegrationAnalytics>>({});
  const [analyticsSite, setAnalyticsSite] = createSignal<Record<string, string>>({});
  const [expandedHook, setExpandedHook] = createSignal<string>();
  const [deliveries, setDeliveries] = createSignal<Record<string, WebhookDelivery[]>>({});
  const [createdSecret, setCreatedSecret] = createSignal("");

  const [sheet, setSheet] = createSignal<"connector" | "webhook" | "alert" | "inbound">();
  const [intForm, setIntForm] = createSignal({ name: "", base_url: "", api_key: "", site_id: "" });
  const [hookForm, setHookForm] = createSignal({ url: "", secret: "", events: [] as string[] });
  const [alertForm, setAlertForm] = createSignal({
    name: "",
    kind: UpsertAlertRuleRequest.kind.HEARTBEAT_SILENCE as UpsertAlertRuleRequest.kind,
    component: "",
    threshold: "5",
    window: "15",
  });
  const [inboundForm, setInboundForm] = createSignal({
    name: "",
    mode: CreateInboundHookRequest.mode.EVENT as CreateInboundHookRequest.mode,
    job_id: "",
    function_id: "",
    secret: "",
  });
  const [marker, setMarker] = createSignal({ version: "", ref: "", environment: "", note: "" });

  const integrations = createFetch(() => projectId, async (id) => (await api(IntegrationsService).listIntegrations({ projectId: id })).items, { keep: true });
  const webhooks = createFetch(() => projectId, async (id) => (await api(WebhooksService).listWebhooks({ projectId: id })).items, { keep: true });
  const alerts = createFetch(() => projectId, async (id) => (await api(AlertsService).listAlertRules({ projectId: id })).items, { keep: true });
  const inbound = createFetch(() => projectId, async (id) => (await api(InboundService).listInboundHooks({ projectId: id })).items, { keep: true });
  const jobs = createFetch(() => projectId, async (id) => (await api(AutomationService).listScheduledJobs({ projectId: id })).items, { keep: true });
  const functions = createFetch(() => projectId, async (id) => (await api(FunctionsService).listFunctions({ projectId: id })).items, { keep: true });

  const refreshAll = () => Promise.all([integrations.reload(), webhooks.reload(), alerts.reload(), inbound.reload()]);

  const loadAnalytics = async (item: Integration, site?: string) => {
    await ws.act(`int-an-${item.id}`, "", async () => {
      const res = await api(IntegrationsService).getIntegrationAnalytics({
        projectId,
        integrationId: item.id,
        site: site || analyticsSite()[item.id] || item.site_id || undefined,
        days: 30,
      });
      setAnalytics((prev) => ({ ...prev, [item.id]: res }));
    });
  };

  const toggleAnalytics = (item: Integration) => {
    if (expandedInt() === item.id) return void setExpandedInt(undefined);
    setExpandedInt(item.id);
    void loadAnalytics(item);
  };

  const addConnector = async () => {
    const f = intForm();
    const ok = await ws.act("int-add", `Added connector ${f.name.trim()}`, () =>
      api(IntegrationsService).createIntegration({
        projectId,
        requestBody: {
          name: f.name.trim(),
          type: CreateIntegrationRequest.type.RYBBIT,
          base_url: f.base_url.trim(),
          api_key: f.api_key.trim() || undefined,
          site_id: f.site_id.trim() || undefined,
        },
      }),
    );
    if (!ok) return;
    setSheet(undefined);
    setIntForm({ name: "", base_url: "", api_key: "", site_id: "" });
    await integrations.reload();
  };

  const testConnector = async (item: Integration) => {
    await ws.act(`int-test-${item.id}`, "", async () => {
      const res = await api(IntegrationsService).testIntegration({ projectId, integrationId: item.id });
      if (res.ok) ws.say("done", `${item.name} responded (${res.status_code ?? "ok"})`);
      else ws.fail(`${item.name}: ${res.error ?? "health check failed"}`);
    });
    await integrations.reload();
  };

  const removeConnector = async (item: Integration) => {
    const ok = await ws.act(`int-del-${item.id}`, `Deleted connector ${item.name}`, () =>
      api(IntegrationsService).deleteIntegration({ projectId, integrationId: item.id }),
    );
    if (ok) await integrations.reload();
  };

  const addWebhook = async () => {
    const f = hookForm();
    const ok = await ws.act("hook-add", "Added outbound webhook", async () => {
      const res = await api(WebhooksService).createWebhook({
        projectId,
        requestBody: {
          url: f.url.trim(),
          secret: f.secret.trim() || undefined,
          events: f.events.length ? (f.events as typeof WEBHOOK_EVENTS[number][]) : undefined,
          enabled: true,
        },
      });
      if (res.secret) setCreatedSecret(res.secret);
    });
    if (!ok) return;
    setSheet(undefined);
    setHookForm({ url: "", secret: "", events: [] });
    await webhooks.reload();
  };

  const toggleWebhook = async (hook: Webhook) => {
    const ok = await ws.act(`hook-tog-${hook.id}`, `${hook.enabled ? "Disabled" : "Enabled"} webhook`, () =>
      api(WebhooksService).updateWebhook({ projectId, webhookId: hook.id, requestBody: { enabled: !hook.enabled } }),
    );
    if (ok) await webhooks.reload();
  };

  const testWebhook = async (hook: Webhook) => {
    const ok = await ws.act(`hook-test-${hook.id}`, "Sent test webhook delivery", () =>
      api(WebhooksService).testWebhook({ projectId, webhookId: hook.id }),
    );
    if (ok) await loadDeliveries(hook.id);
  };

  const loadDeliveries = async (webhookId: string) => {
    try {
      const res = await api(WebhooksService).listWebhookDeliveries({ projectId, webhookId, limit: 25 });
      setDeliveries((prev) => ({ ...prev, [webhookId]: res.items }));
    } catch {
      // Leave current rows.
    }
  };

  const toggleDeliveries = (hook: Webhook) => {
    if (expandedHook() === hook.id) return void setExpandedHook(undefined);
    setExpandedHook(hook.id);
    void loadDeliveries(hook.id);
  };

  const removeWebhook = async (hook: Webhook) => {
    const ok = await ws.act(`hook-del-${hook.id}`, "Deleted webhook", () =>
      api(WebhooksService).deleteWebhook({ projectId, webhookId: hook.id }),
    );
    if (ok) await webhooks.reload();
  };

  const addAlert = async () => {
    const f = alertForm();
    const threshold = parseInt(f.threshold, 10) || 1;
    const config =
      f.kind === UpsertAlertRuleRequest.kind.HEARTBEAT_SILENCE
        ? { component: f.component.trim() || undefined, threshold_minutes: threshold }
        : { component: f.component.trim() || undefined, threshold_count: threshold, window_minutes: parseInt(f.window, 10) || 15 };
    const ok = await ws.act("alert-add", `Added alert rule ${f.name.trim()}`, () =>
      api(AlertsService).createAlertRule({
        projectId,
        requestBody: { name: f.name.trim(), kind: f.kind, config, enabled: true },
      }),
    );
    if (!ok) return;
    setSheet(undefined);
    setAlertForm({ name: "", kind: UpsertAlertRuleRequest.kind.HEARTBEAT_SILENCE, component: "", threshold: "5", window: "15" });
    await alerts.reload();
  };

  const toggleAlert = async (rule: AlertRule) => {
    const ok = await ws.act(`alert-tog-${rule.id}`, `${rule.enabled ? "Paused" : "Enabled"} ${rule.name}`, () =>
      api(AlertsService).updateAlertRule({
        projectId,
        ruleId: rule.id,
        requestBody: { name: rule.name, kind: rule.kind as unknown as UpsertAlertRuleRequest.kind, config: rule.config, enabled: !rule.enabled },
      }),
    );
    if (ok) await alerts.reload();
  };

  const removeAlert = async (rule: AlertRule) => {
    const ok = await ws.act(`alert-del-${rule.id}`, `Deleted alert ${rule.name}`, () =>
      api(AlertsService).deleteAlertRule({ projectId, ruleId: rule.id }),
    );
    if (ok) await alerts.reload();
  };

  const addInbound = async () => {
    const f = inboundForm();
    const ok = await ws.act("in-add", `Added inbound hook ${f.name.trim()}`, () =>
      api(InboundService).createInboundHook({
        projectId,
        requestBody: {
          name: f.name.trim(),
          mode: f.mode,
          job_id: f.mode === CreateInboundHookRequest.mode.JOB ? f.job_id : undefined,
          function_id: f.mode === CreateInboundHookRequest.mode.FUNCTION ? f.function_id : undefined,
          secret: f.secret.trim() || undefined,
          enabled: true,
        },
      }),
    );
    if (!ok) return;
    setSheet(undefined);
    setInboundForm({ name: "", mode: CreateInboundHookRequest.mode.EVENT, job_id: "", function_id: "", secret: "" });
    await inbound.reload();
  };

  const removeInbound = async (id: string, name: string) => {
    const ok = await ws.act(`in-del-${id}`, `Deleted inbound hook ${name}`, () =>
      api(InboundService).deleteInboundHook({ projectId, hookId: id }),
    );
    if (ok) await inbound.reload();
  };

  const recordMarker = async (e: SubmitEvent) => {
    e.preventDefault();
    const f = marker();
    const ok = await ws.act("deploy-marker", "Recorded deploy marker", () =>
      api(WebhooksService).createDeployMarker({
        projectId,
        requestBody: {
          version: f.version.trim() || undefined,
          ref: f.ref.trim() || undefined,
          environment: f.environment.trim() || undefined,
          note: f.note.trim() || undefined,
        },
      }),
    );
    if (ok) setMarker({ version: "", ref: "", environment: "", note: "" });
  };

  const fnName = (id?: string) => (functions.data() ?? []).find((f) => f.id === id)?.name ?? "function";
  const jobName = (id?: string) => (jobs.data() ?? []).find((j) => j.id === id)?.name ?? "job";
  const toggleEvent = (ev: string) =>
    setHookForm((f) => ({ ...f, events: f.events.includes(ev) ? f.events.filter((x) => x !== ev) : [...f.events, ev] }));

  return (
    <>
      <PageIntro
        actions={
          <>
            <Button onClick={() => void refreshAll()}><IconRefresh />Refresh</Button>
            <Show when={ws.canWrite()}>
              <Button
                tone="primary"
                onClick={() => setSheet(tab() === "connectors" ? "connector" : tab() === "webhooks" ? "webhook" : tab() === "alerts" ? "alert" : "inbound")}
              >
                <IconPlus />
                {tab() === "connectors" ? "Add connector" : tab() === "webhooks" ? "Add webhook" : tab() === "alerts" ? "Add alert rule" : "Add inbound hook"}
              </Button>
            </Show>
          </>
        }
      >
        External connectors (Rybbit analytics), HMAC-signed outbound webhooks, transition-based telemetry alerts, and public inbound ingest hooks.
      </PageIntro>

      <Show when={createdSecret()}>
        <Plate
          title="Webhook secret - shown once"
          note="Use it to verify X-Grille-Signature (HMAC-SHA256) on incoming deliveries."
          actions={
            <>
              <CopyButton text={createdSecret()} label="Copy webhook secret">Copy</CopyButton>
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
        label="Connection sections"
        value={tab()}
        options={[
          { value: "connectors", label: "Connectors", count: integrations.data()?.length },
          { value: "webhooks", label: "Webhooks", count: webhooks.data()?.length },
          { value: "alerts", label: "Alerts", count: alerts.data()?.length },
          { value: "inbound", label: "Inbound hooks", count: inbound.data()?.length },
        ]}
        onPick={setTab}
      />

      <Show when={tab() === "connectors"}>
        <Plate title="Connectors" note="Credentials are encrypted at rest and never returned to the browser.">
          <Listing from={integrations} empty={<Empty title="No connectors yet">Attach a self-hosted Rybbit instance to inspect traffic alongside telemetry.</Empty>}>
            {(items) => (
              <Table label="Connectors" columns={["Name", "Type", "URL", "Status", "Last check", ""]}>
                <For each={items()}>
                  {(item) => (
                    <>
                      <tr>
                        <td class="name">{item.name}</td>
                        <td data-label="Type"><Tag>{item.type}</Tag></td>
                        <td class="mono soft" data-label="URL" style="max-width:14rem;overflow:hidden;text-overflow:ellipsis">{item.base_url}</td>
                        <td data-label="Status"><Tag tone={statusTone(item.status)}>{item.status}</Tag></td>
                        <td class="soft" data-label="Last check" title={formatDate(item.last_health_at)}>{relative(item.last_health_at)}</td>
                        <td class="act">
                          <div>
                            <Show when={item.type === "rybbit"}>
                              <IconButton label={`Analytics for ${item.name}`} onClick={() => toggleAnalytics(item)}><IconChevron /></IconButton>
                            </Show>
                            <IconButton label={`Test ${item.name}`} busy={ws.busy(`int-test-${item.id}`)} onClick={() => void testConnector(item)}><IconPlay /></IconButton>
                            <Show when={ws.canWrite()}>
                              <DeleteButton label={`Delete ${item.name}`} onConfirm={() => void removeConnector(item)} />
                            </Show>
                          </div>
                        </td>
                      </tr>
                      <Show when={expandedInt() === item.id}>
                        <tr>
                          <td colSpan={6} class="inset">
                            <AnalyticsView
                              data={analytics()[item.id]}
                              busy={ws.busy(`int-an-${item.id}`)}
                              site={analyticsSite()[item.id] ?? item.site_id ?? ""}
                              onSite={(site) => {
                                setAnalyticsSite((prev) => ({ ...prev, [item.id]: site }));
                                void loadAnalytics(item, site);
                              }}
                            />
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

      <Show when={tab() === "webhooks"}>
        <Plate title="Outbound webhooks" note={<>Signed with <code>X-Grille-Signature</code> (HMAC-SHA256 over the raw body).</>}>
          <Listing from={webhooks} empty={<Empty title="No webhooks yet">Add an endpoint to receive errors, deploys, alerts, or domain events.</Empty>}>
            {(items) => (
              <Table label="Webhooks" columns={["Endpoint", "Events", "State", ""]}>
                <For each={items()}>
                  {(hook) => (
                    <>
                      <tr>
                        <td class="mono name" style="max-width:18rem;overflow:hidden;text-overflow:ellipsis">{hook.url}</td>
                        <td data-label="Events">
                          <Show when={hook.events.length > 0} fallback={<Tag>all</Tag>}>
                            <div class="flex flex-wrap gap-1"><For each={hook.events}>{(ev) => <Tag>{ev}</Tag>}</For></div>
                          </Show>
                        </td>
                        <td data-label="State">
                          <Show when={ws.canWrite()} fallback={<Tag tone={hook.enabled ? "ok" : "plain"}>{hook.enabled ? "on" : "off"}</Tag>}>
                            <Button small tone={hook.enabled ? "plain" : "quiet"} busy={ws.busy(`hook-tog-${hook.id}`)} onClick={() => void toggleWebhook(hook)}>
                              {hook.enabled ? "On" : "Off"}
                            </Button>
                          </Show>
                        </td>
                        <td class="act">
                          <div>
                            <IconButton label="Deliveries" onClick={() => toggleDeliveries(hook)}><IconChevron /></IconButton>
                            <IconButton label="Send test" busy={ws.busy(`hook-test-${hook.id}`)} onClick={() => void testWebhook(hook)}><IconPlay /></IconButton>
                            <Show when={ws.canWrite()}>
                              <DeleteButton label="Delete webhook" onConfirm={() => void removeWebhook(hook)} />
                            </Show>
                          </div>
                        </td>
                      </tr>
                      <Show when={expandedHook() === hook.id}>
                        <tr>
                          <td colSpan={4} class="inset">
                            <Show when={(deliveries()[hook.id] ?? []).length > 0} fallback={<p class="plate-foot">No deliveries yet.</p>}>
                              <Table label="Deliveries" columns={["Event", "Status", "Attempts", "HTTP", "Error", "When"]}>
                                <For each={deliveries()[hook.id] ?? []}>
                                  {(d) => (
                                    <tr>
                                      <td class="mono">{d.event_type}</td>
                                      <td data-label="Status"><Tag tone={statusTone(d.status)}>{d.status}</Tag></td>
                                      <td class="mono soft" data-label="Attempts">{d.attempts}</td>
                                      <td class="mono soft" data-label="HTTP">{d.last_status_code ?? "-"}</td>
                                      <td class="soft" data-label="Error">{d.last_error || "-"}</td>
                                      <td class="soft" data-label="When">{relative(d.delivered_at ?? d.created_at)}</td>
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

        <Show when={ws.canWrite()}>
          <Plate title="Deploy marker" note={<>Record a release and emit <code>deploy.marker</code> to subscribed webhooks and the event stream.</>}>
            <form class="plate-body grid gap-3" onSubmit={(e) => void recordMarker(e)}>
              <div class="halves">
                <Input label="Version" placeholder="1.0.0" value={marker().version} onInput={(e) => setMarker((m) => ({ ...m, version: e.currentTarget.value }))} />
                <Input label="Ref" class="code" placeholder="git sha or tag" value={marker().ref} onInput={(e) => setMarker((m) => ({ ...m, ref: e.currentTarget.value }))} />
                <Input label="Environment" placeholder="production" value={marker().environment} onInput={(e) => setMarker((m) => ({ ...m, environment: e.currentTarget.value }))} />
                <Input label="Note" placeholder="optional" value={marker().note} onInput={(e) => setMarker((m) => ({ ...m, note: e.currentTarget.value }))} />
              </div>
              <div class="actions">
                <Button tone="primary" type="submit" busy={ws.busy("deploy-marker")} disabled={!marker().version.trim() && !marker().ref.trim()}>
                  Record deploy marker
                </Button>
              </div>
            </form>
          </Plate>
        </Show>
      </Show>

      <Show when={tab() === "alerts"}>
        <Plate title="Alert rules" note={<>Fires <code>alert.fired</code> once on breach and <code>alert.resolved</code> on recovery.</>}>
          <Listing from={alerts} empty={<Empty title="No alert rules yet">Watch for silent heartbeats or sudden error spikes.</Empty>}>
            {(items) => (
              <Table label="Alert rules" columns={["Name", "Condition", "Scope", "State", ""]}>
                <For each={items()}>
                  {(rule) => (
                    <tr>
                      <td class="mono name">{rule.name}</td>
                      <td class="soft" data-label="Condition">
                        {rule.kind === "heartbeat_silence"
                          ? `No heartbeat for ${rule.config.threshold_minutes ?? "?"} min`
                          : `At least ${rule.config.threshold_count ?? "?"} errors in ${rule.config.window_minutes ?? 15} min`}
                      </td>
                      <td data-label="Scope"><Tag>{rule.config.component || "all components"}</Tag></td>
                      <td data-label="State">
                        <Show
                          when={rule.firing.length > 0}
                          fallback={<Tag tone={rule.enabled ? "ok" : "plain"}>{rule.enabled ? "watching" : "paused"}</Tag>}
                        >
                          <Tag tone="bad">firing: {rule.firing.join(", ")}</Tag>
                        </Show>
                      </td>
                      <td class="act">
                        <Show when={ws.canWrite()}>
                          <div>
                            <Button small tone="quiet" busy={ws.busy(`alert-tog-${rule.id}`)} onClick={() => void toggleAlert(rule)}>
                              {rule.enabled ? "Pause" : "Enable"}
                            </Button>
                            <DeleteButton label={`Delete ${rule.name}`} onConfirm={() => void removeAlert(rule)} />
                          </div>
                        </Show>
                      </td>
                    </tr>
                  )}
                </For>
              </Table>
            )}
          </Listing>
        </Plate>
      </Show>

      <Show when={tab() === "inbound"}>
        <Plate title="Inbound hooks" note={<>Public POST endpoints that emit <code>inbound.received</code>, trigger a job, or invoke a function.</>}>
          <Listing from={inbound} empty={<Empty title="No inbound hooks yet">Create one to receive webhooks from external services like GitHub or Stripe.</Empty>}>
            {(items) => (
              <Table label="Inbound hooks" columns={["Name", "Mode", "Security", "Last received", ""]}>
                <For each={items()}>
                  {(hook) => (
                    <tr>
                      <td class="mono name">{hook.name}</td>
                      <td data-label="Mode">
                        <Tag>
                          {hook.mode === "job" ? `job: ${jobName(hook.job_id)}` : hook.mode === "function" ? `fn: ${fnName(hook.function_id)}` : "event"}
                        </Tag>
                      </td>
                      <td data-label="Security"><Tag tone={hook.has_secret ? "ok" : "plain"}>{hook.has_secret ? "signed" : "token only"}</Tag></td>
                      <td class="soft" data-label="Last received" title={formatDate(hook.last_received_at)}>{relative(hook.last_received_at)}</td>
                      <td class="act">
                        <div>
                          <CopyButton text={hook.url} label={`Copy URL for ${hook.name}`}>URL</CopyButton>
                          <Show when={ws.canWrite()}>
                            <DeleteButton label={`Delete ${hook.name}`} onConfirm={() => void removeInbound(hook.id, hook.name)} />
                          </Show>
                        </div>
                      </td>
                    </tr>
                  )}
                </For>
              </Table>
            )}
          </Listing>
        </Plate>
      </Show>

      <Sheet open={sheet() === "connector"} onClose={() => setSheet(undefined)} title="Add connector">
        <SheetForm submit="Add connector" busy={ws.busy("int-add")} onSubmit={() => void addConnector()} onCancel={() => setSheet(undefined)}>
          <Select label="Type" value="rybbit" disabled options={[{ value: "rybbit", label: "Rybbit - web analytics" }]} onPick={() => {}} />
          <Input label="Name" placeholder="marketing-site" required value={intForm().name} onInput={(e) => setIntForm((f) => ({ ...f, name: e.currentTarget.value }))} />
          <Input label="Base URL" type="url" placeholder="https://analytics.example.com" required value={intForm().base_url} onInput={(e) => setIntForm((f) => ({ ...f, base_url: e.currentTarget.value }))} />
          <Input label="API key" type="password" placeholder="Encrypted at rest" value={intForm().api_key} onInput={(e) => setIntForm((f) => ({ ...f, api_key: e.currentTarget.value }))} />
          <Input label="Site ID (optional)" value={intForm().site_id} onInput={(e) => setIntForm((f) => ({ ...f, site_id: e.currentTarget.value }))} />
        </SheetForm>
      </Sheet>

      <Sheet open={sheet() === "webhook"} onClose={() => setSheet(undefined)} title="Add outbound webhook" wide>
        <SheetForm submit="Create webhook" busy={ws.busy("hook-add")} onSubmit={() => void addWebhook()} onCancel={() => setSheet(undefined)}>
          <Input label="Endpoint URL" type="url" placeholder="https://hooks.example.com/grille" required value={hookForm().url} onInput={(e) => setHookForm((f) => ({ ...f, url: e.currentTarget.value }))} />
          <Input label="Signing secret (optional)" type="password" placeholder="Generated if blank" value={hookForm().secret} onInput={(e) => setHookForm((f) => ({ ...f, secret: e.currentTarget.value }))} />
          <div class="field">
            <span class="field-label">Events</span>
            <div class="choice">
              <For each={WEBHOOK_EVENTS}>
                {(ev) => (
                  <button type="button" aria-pressed={hookForm().events.includes(ev)} onClick={() => toggleEvent(ev)}>{ev}</button>
                )}
              </For>
            </div>
            <p class="hint">None selected subscribes to every event.</p>
          </div>
        </SheetForm>
      </Sheet>

      <Sheet open={sheet() === "alert"} onClose={() => setSheet(undefined)} title="Add alert rule">
        <SheetForm submit="Create rule" busy={ws.busy("alert-add")} onSubmit={() => void addAlert()} onCancel={() => setSheet(undefined)}>
          <Input label="Name" class="code" placeholder="api_down" required value={alertForm().name} onInput={(e) => setAlertForm((f) => ({ ...f, name: e.currentTarget.value }))} />
          <Select
            label="Condition"
            value={alertForm().kind}
            options={[
              { value: UpsertAlertRuleRequest.kind.HEARTBEAT_SILENCE, label: "Heartbeat silence" },
              { value: UpsertAlertRuleRequest.kind.ERROR_SPIKE, label: "Error spike" },
            ]}
            onPick={(kind) => setAlertForm((f) => ({ ...f, kind: kind as UpsertAlertRuleRequest.kind }))}
          />
          <Input label="Component (optional)" placeholder="Blank watches all components" value={alertForm().component} onInput={(e) => setAlertForm((f) => ({ ...f, component: e.currentTarget.value }))} />
          <div class="halves">
            <Input
              label={alertForm().kind === UpsertAlertRuleRequest.kind.HEARTBEAT_SILENCE ? "Silent for (minutes)" : "Minimum errors"}
              type="number"
              min={1}
              required
              value={alertForm().threshold}
              onInput={(e) => setAlertForm((f) => ({ ...f, threshold: e.currentTarget.value }))}
            />
            <Show when={alertForm().kind === UpsertAlertRuleRequest.kind.ERROR_SPIKE}>
              <Input label="Window (minutes)" type="number" min={1} value={alertForm().window} onInput={(e) => setAlertForm((f) => ({ ...f, window: e.currentTarget.value }))} />
            </Show>
          </div>
        </SheetForm>
      </Sheet>

      <Sheet open={sheet() === "inbound"} onClose={() => setSheet(undefined)} title="Add inbound hook">
        <SheetForm submit="Create hook" busy={ws.busy("in-add")} onSubmit={() => void addInbound()} onCancel={() => setSheet(undefined)}>
          <Input label="Name" class="code" placeholder="github_ci" required value={inboundForm().name} onInput={(e) => setInboundForm((f) => ({ ...f, name: e.currentTarget.value }))} />
          <Select
            label="On receive"
            value={inboundForm().mode}
            options={[
              { value: CreateInboundHookRequest.mode.EVENT, label: "Publish inbound.received event" },
              { value: CreateInboundHookRequest.mode.JOB, label: "Trigger a scheduled job" },
              { value: CreateInboundHookRequest.mode.FUNCTION, label: "Invoke a function" },
            ]}
            onPick={(mode) => setInboundForm((f) => ({ ...f, mode: mode as CreateInboundHookRequest.mode }))}
          />
          <Show when={inboundForm().mode === CreateInboundHookRequest.mode.JOB}>
            <Select
              label="Job"
              value={inboundForm().job_id}
              options={[{ value: "", label: "Select a job..." }, ...(jobs.data() ?? []).map((j) => ({ value: j.id, label: j.name }))]}
              onPick={(job_id) => setInboundForm((f) => ({ ...f, job_id }))}
            />
          </Show>
          <Show when={inboundForm().mode === CreateInboundHookRequest.mode.FUNCTION}>
            <Select
              label="Function"
              value={inboundForm().function_id}
              options={[{ value: "", label: "Select a function..." }, ...(functions.data() ?? []).map((f) => ({ value: f.id, label: f.name }))]}
              onPick={(function_id) => setInboundForm((f) => ({ ...f, function_id }))}
            />
          </Show>
          <Input label="Secret (optional)" type="password" placeholder="Require X-Grille-Signature" value={inboundForm().secret} onInput={(e) => setInboundForm((f) => ({ ...f, secret: e.currentTarget.value }))} />
        </SheetForm>
      </Sheet>
    </>
  );
}

function AnalyticsView(props: { data?: IntegrationAnalytics; busy: boolean; site: string; onSite: (site: string) => void }) {
  const maxSeries = createMemo(() => Math.max(1, ...(props.data?.series ?? []).map((p) => p.sessions ?? 0)));
  const ov = () => props.data?.overview;
  return (
    <div class="plate-body pt-4 grid gap-4">
      <Show when={!props.busy && props.data} fallback={<p class="soft">{props.busy ? "Loading analytics..." : "No analytics loaded."}</p>}>
        <Show when={(props.data?.sites?.length ?? 0) > 1}>
          <div style="max-width:20rem">
            <Select
              label="Site"
              value={props.site}
              options={(props.data?.sites ?? []).map((s) => ({ value: s.site_id, label: s.domain ? `${s.name} (${s.domain})` : s.name }))}
              onPick={props.onSite}
            />
          </div>
        </Show>
        <dl class="facts">
          <div><dt>Sessions</dt><dd>{ov()?.sessions?.toLocaleString() ?? "-"}</dd></div>
          <div><dt>Pageviews</dt><dd>{ov()?.pageviews?.toLocaleString() ?? "-"}</dd></div>
          <div><dt>Users</dt><dd>{ov()?.users?.toLocaleString() ?? "-"}</dd></div>
          <div><dt>Pages / session</dt><dd>{ov()?.pages_per_session ?? "-"}</dd></div>
          <div><dt>Bounce %</dt><dd>{ov()?.bounce_rate ?? "-"}</dd></div>
          <div><dt>Avg duration</dt><dd>{ov()?.session_duration != null ? `${ov()!.session_duration}s` : "-"}</dd></div>
        </dl>
        <Show when={(props.data?.series?.length ?? 0) > 0}>
          <div class="chart" role="img" aria-label={`Sessions over ${plural(props.data!.window_days, "day")}`}>
            <For each={props.data!.series!}>
              {(point) => (
                <div title={`${point.time?.slice(0, 10) ?? ""}: ${point.sessions ?? 0} sessions`}>
                  <i style={{ height: `${Math.max(4, ((point.sessions ?? 0) / maxSeries()) * 100)}%`, background: "var(--accent)" }} />
                </div>
              )}
            </For>
          </div>
        </Show>
        <div class="halves">
          <BarTable title="Top pages" items={props.data?.top_pages} />
          <BarTable title="Top referrers" items={props.data?.top_referrers} />
        </div>
      </Show>
    </div>
  );
}

function BarTable(props: { title: string; items?: { value: string; count: number }[] }) {
  const max = createMemo(() => Math.max(1, ...(props.items ?? []).map((i) => i.count)));
  return (
    <div class="grid gap-2">
      <h3 class="text-[0.8125rem] font-semibold">{props.title}</h3>
      <Show when={(props.items?.length ?? 0) > 0} fallback={<p class="soft text-sm">No data in window.</p>}>
        <div class="grid gap-2">
          <For each={props.items ?? []}>
            {(item) => (
              <div class="bar-row">
                <span class="mono" title={item.value}>{item.value}</span>
                <span class="bar-track"><span class="bar-fill" style={{ width: `${(item.count / max()) * 100}%` }} /></span>
                <span>{item.count.toLocaleString()}</span>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
