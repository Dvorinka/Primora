import {
  AlertsService,
  AutomationService,
  FunctionsService,
  OrganizationsService,
  ProjectsService,
  SecretsService,
  TelemetryService,
} from "@grille/api-client";
import { For, Show, createMemo } from "solid-js";
import { api, createFetch } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { actor, auditSentence, traffic, type Lane } from "../../lib/audit";
import { formatBytes, formatDate, plural, relative } from "../../lib/format";
import { needs } from "../../lib/needs";
import type { ViewType } from "../../lib/views";
import { Button } from "../../ui/controls";
import { Empty, Failed, Loading, PageIntro, Plate } from "../../ui/layout";

/** A part of the overview that may be off limits to this role must not blank the rest. */
const orNone = <T,>(request: Promise<{ items: T[] }>) => request.then((result) => result.items).catch((): T[] => []);

export function Overview() {
  const ws = useWorkspace();
  const projectId = ws.project()!.id;

  const summary = createFetch(() => projectId, (id) => api(ProjectsService).getProjectOverview({ projectId: id }));
  const audit = createFetch(() => projectId, (id) => api(ProjectsService).listAuditLogs({ projectId: id, limit: 200 }));
  const rest = createFetch(
    () => ({ projectId, organizationId: ws.org()!.id }),
    async ({ projectId, organizationId }) => {
      const [alerts, issues, jobs, keys, functions, secrets, invitations] = await Promise.all([
        orNone(api(AlertsService).listAlertRules({ projectId })),
        orNone(api(TelemetryService).listTelemetryIssues({ projectId })),
        orNone(api(AutomationService).listScheduledJobs({ projectId })),
        orNone(api(ProjectsService).listApiKeys({ projectId })),
        orNone(api(FunctionsService).listFunctions({ projectId })),
        orNone(api(SecretsService).listProjectSecrets({ projectId })),
        orNone(api(OrganizationsService).listOrganizationInvitations({ organizationId })),
      ]);
      return { alerts, issues, jobs, keys, functions, secrets, invitations };
    },
  );

  const list = createMemo(() => (rest.data() ? needs(rest.data()!) : undefined));
  const lanes = createMemo(() => traffic(audit.data()?.items ?? []));

  const stock = (): [ViewType, string, string][] => {
    const s = summary.data();
    const r = rest.data();
    if (!s || !r) return [];
    return [
      ["storage", "Files", `${s.object_count.toLocaleString()}, ${formatBytes(s.object_bytes_total)}`],
      ["storage", "Buckets", String(s.bucket_count)],
      ["functions", "Functions", String(r.functions.length)],
      ["automation", "Schedules", String(r.jobs.filter((job) => job.enabled).length)],
      ["integrations", "Webhooks", String(s.webhook_count)],
      ["vault", "Secrets", String(r.secrets.length)],
      ["agents", "Keys", String(s.active_api_key_count)],
      ["members", "Members", String(s.member_count)],
    ];
  };

  return (
    <>
      <PageIntro actions={<Button tone="primary" onClick={() => ws.go("agents")}>Let an agent in</Button>}>
        {ws.project()!.description || `What needs you in ${ws.project()!.name}, and who has been at work.`}
      </PageIntro>

      <Plate title={list()?.length ? `${plural(list()!.length, "thing")} to look at` : "To look at"}>
        <Show when={list()} fallback={<Loading rows={3} />}>
          {(items) => (
            <Show
              when={items().length > 0}
              fallback={<Empty title="Nothing needs you">No alerts, no failed schedules and no errors in the last day.</Empty>}
            >
              <ul class="needs">
                <For each={items()}>
                  {(need) => (
                    <li>
                      <span class={`lamp lamp-${need.tone}`} aria-hidden="true" />
                      <div class="min-w-0">
                        <h3 class="font-sans font-semibold wrap-anywhere">{need.title}</h3>
                        <p>{need.detail}</p>
                      </div>
                      <Button small onClick={() => ws.go(need.view)}>{need.action}</Button>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          )}
        </Show>
      </Plate>

      <Plate
        title="Who was here in the last 24 hours"
        note="Every change is signed, by a person or by a key. A brighter cell means a busier hour."
        actions={<Button small onClick={() => ws.go("audit")}>Open the audit log</Button>}
      >
        <Show when={!audit.error()} fallback={<Failed text={audit.error()} retry={audit.reload} />}>
          <Show when={audit.data()} fallback={<Loading rows={3} />}>
            {(page) => (
              <Show when={lanes().length > 0} fallback={<Quiet at={page().items[0]?.created_at} />}>
                <div class="traffic">
                  <Lanes title="People" lanes={lanes().filter((lane) => !lane.agent)} />
                  <Lanes title="Agents and schedules" lanes={lanes().filter((lane) => lane.agent)} />
                  <div class="traffic-row" aria-hidden="true">
                    <span />
                    <div class="cells-axis"><span>24 h ago</span><span>now</span></div>
                    <span />
                  </div>
                  <Show when={page().items.length === 200 && page().total > 200}>
                    <p class="hint">Counted from the latest 200 changes. There were more.</p>
                  </Show>
                </div>
              </Show>
            )}
          </Show>
        </Show>
      </Plate>

      <div class="halves">
        <Plate title="Latest changes">
          <Show when={audit.data()} fallback={<Loading rows={5} />}>
            {(page) => (
              <ul class="needs">
                <For each={page().items.slice(0, 6)} fallback={<li><span /><p>No changes yet.</p></li>}>
                  {(log) => (
                    <li>
                      <span class={`lamp ${log.actor_type === "user" ? "" : "lamp-warn"}`} aria-hidden="true" />
                      <p class="wrap-anywhere"><b class="text-text">{actor(log)}</b> {auditSentence(log)}</p>
                      <time class="soft text-[0.8125rem]" title={formatDate(log.created_at)}>{relative(log.created_at)}</time>
                    </li>
                  )}
                </For>
              </ul>
            )}
          </Show>
        </Plate>
        <Plate title="What this project holds">
          <Show when={!summary.error()} fallback={<Failed text={summary.error()} retry={summary.reload} />}>
            <Show when={stock().length > 0} fallback={<Loading rows={4} />}>
              <div class="stock">
                <For each={stock()}>
                  {([view, label, count]) => <button type="button" onClick={() => ws.go(view)}><span>{label}</span><b>{count}</b></button>}
                </For>
              </div>
            </Show>
          </Show>
        </Plate>
      </div>
    </>
  );
}

function Quiet(props: { at?: string }) {
  return (
    <Empty title="Nobody has changed anything">
      {props.at ? `The last change was ${relative(props.at)}.` : "Changes show up here as soon as a person or an agent makes one."}
    </Empty>
  );
}

function Lanes(props: { title: string; lanes: Lane[] }) {
  const most = () => Math.max(1, ...props.lanes.flatMap((lane) => lane.hours));
  return (
    <Show when={props.lanes.length > 0}>
      <h3>{props.title}</h3>
      <For each={props.lanes.slice(0, 8)}>
        {(lane) => (
          <div class="traffic-row">
            <span title={lane.name}>{lane.name}</span>
            <div class="cells" role="img" aria-label={`${lane.name}: ${plural(lane.total, "change")} in 24 hours`}>
              <For each={lane.hours}>
                {(count, i) => (
                  <i
                    data-lit={count > 0 ? "" : undefined}
                    style={{ "--lit": `${35 + (65 * count) / most()}%` }}
                    title={count > 0 ? `${plural(count, "change")}, ${23 - i()} to ${24 - i()} h ago` : undefined}
                  />
                )}
              </For>
            </div>
            <span>{lane.total}</span>
          </div>
        )}
      </For>
    </Show>
  );
}
