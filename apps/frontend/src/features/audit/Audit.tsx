import { ProjectsService, type AuditLog } from "@grille/api-client";
import { For, Show, createSignal } from "solid-js";
import { api, createFetch } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { actor, auditSentence } from "../../lib/audit";
import { formatDate, plural, relative } from "../../lib/format";
import { Button, Choice, Input, Select } from "../../ui/controls";
import { IconDownload, IconRefresh } from "../../ui/icons";
import { Empty, Failed, Loading, PageIntro, Plate, Table, Tag } from "../../ui/layout";

const PAGE_SIZE = 25;

const ACTIONS = [
  "",
  "platform.bootstrap",
  "organization.created",
  "organization.updated",
  "organization.deleted",
  "organization.member.role_updated",
  "organization.member.removed",
  "project.created",
  "project.updated",
  "project.deleted",
  "project.member.role_updated",
  "project.member.removed",
  "invitation.created",
  "invitation.accepted",
  "invitation.revoked",
  "bucket.created",
  "bucket.updated",
  "bucket.deleted",
  "object.uploaded",
  "object.updated",
  "object.deleted",
  "object.copied",
  "object.moved",
  "api_key.created",
  "api_key.revoked",
  "collection.created",
  "collection.updated",
  "collection.deleted",
  "document.created",
  "document.updated",
  "document.deleted",
  "db_connection.created",
  "db_connection.deleted",
  "db_connection.transferred",
  "secret.set",
  "secret.revealed",
  "secret.deleted",
  "login.set",
  "login.revealed",
  "login.deleted",
  "function.created",
  "function.updated",
  "function.deleted",
  "function.invoked",
  "job.created",
  "job.updated",
  "job.deleted",
  "job.run",
  "webhook.created",
  "webhook.updated",
  "webhook.deleted",
  "webhook.tested",
  "inbound_hook.created",
  "inbound_hook.deleted",
  "integration.created",
  "integration.deleted",
  "integration.tested",
  "alert.created",
  "alert.updated",
  "alert.deleted",
  "deploy.marker",
  "event.published",
];

function actionTone(action: string) {
  if (action.includes("delete") || action.includes("revoke") || action.includes("remove")) return "bad";
  if (action.includes("reveal")) return "warn";
  if (action.includes("create") || action.includes("upload") || action.includes("invite") || action.includes("set")) return "ok";
  return "plain";
}

function exportLogs(logs: AuditLog[], format: "json" | "csv") {
  let content: string;
  let mime: string;
  if (format === "csv") {
    const header = "id,created_at,actor_type,actor_name,action,resource_type,resource_id,request_id";
    const rows = logs.map((l) =>
      [l.id, l.created_at, l.actor_type, l.actor_name, l.action, l.resource_type, l.resource_id, l.request_id]
        .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
        .join(","),
    );
    content = [header, ...rows].join("\n");
    mime = "text/csv";
  } else {
    content = JSON.stringify(logs, null, 2);
    mime = "application/json";
  }
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `grille-audit-${new Date().toISOString().slice(0, 10)}.${format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Audit() {
  const ws = useWorkspace();
  const projectId = ws.project()!.id;

  const [search, setSearch] = createSignal("");
  const [action, setAction] = createSignal("");
  const [actorType, setActorType] = createSignal<"" | "user" | "api_key">("");
  const [offset, setOffset] = createSignal(0);
  const [expanded, setExpanded] = createSignal<string>();

  const page = createFetch(
    () => ({ projectId, q: search().trim(), action: action(), actorType: actorType(), offset: offset() }),
    ({ projectId, q, action, actorType, offset }) =>
      api(ProjectsService).listAuditLogs({
        projectId,
        q: q || undefined,
        action: action || undefined,
        actorType: actorType || undefined,
        limit: PAGE_SIZE,
        offset,
      }),
    { keep: true },
  );

  const logs = () => page.data()?.items ?? [];
  const total = () => page.data()?.total ?? logs().length;
  const currentPage = () => Math.floor(offset() / PAGE_SIZE) + 1;
  const totalPages = () => Math.max(1, Math.ceil(total() / PAGE_SIZE));

  return (
    <>
      <PageIntro
        actions={
          <>
            <Button onClick={() => void page.reload()}><IconRefresh />Refresh</Button>
            <Button disabled={!logs().length} onClick={() => exportLogs(logs(), "csv")}><IconDownload />CSV</Button>
            <Button disabled={!logs().length} onClick={() => exportLogs(logs(), "json")}><IconDownload />JSON</Button>
          </>
        }
      >
        Every mutating request and secret reveal is signed with the person or API key that made it, plus a request ID. Click a row to expand its metadata.
      </PageIntro>

      <Plate title={plural(total(), "event")}>
        <div class="toolbar">
          <Input
            label="Search"
            hideLabel
            placeholder="Search resource, action, actor, or request ID"
            value={search()}
            onInput={(e) => {
              setSearch(e.currentTarget.value);
              setOffset(0);
            }}
          />
          <Select
            label="Action"
            hideLabel
            value={action()}
            options={[{ value: "", label: "All actions" }, ...ACTIONS.slice(1).map((a) => ({ value: a, label: a }))]}
            onPick={(value) => {
              setAction(value);
              setOffset(0);
            }}
          />
          <div class="toolbar-end">
            <Choice
              label="Filter by actor"
              value={actorType()}
              options={[
                { value: "", label: "All" },
                { value: "user", label: "People" },
                { value: "api_key", label: "Agents" },
              ]}
              onPick={(value) => {
                setActorType(value);
                setOffset(0);
              }}
            />
          </div>
        </div>

        <Show when={!page.error()} fallback={<div class="plate-body"><Failed text={page.error()} retry={page.reload} /></div>}>
          <Show when={page.data()} fallback={<Loading rows={6} />}>
            <Show
              when={logs().length > 0}
              fallback={<Empty title="No audit events">Actions against this project appear here as soon as they happen.</Empty>}
            >
              <Table label="Audit log" columns={["Actor", "Action", "Resource", "Request", "When"]}>
                <For each={logs()}>
                  {(log) => (
                    <>
                      <tr class="pick" onClick={() => setExpanded(expanded() === log.id ? undefined : log.id)}>
                        <td class="name">
                          <span class="flex items-center gap-2 flex-wrap">
                            {actor(log)}
                            <Show when={log.actor_type !== "user"}>
                              <Tag tone={log.actor_type === "api_key" ? "warn" : "plain"}>{log.actor_type}</Tag>
                            </Show>
                          </span>
                        </td>
                        <td data-label="Action">
                          <div>{auditSentence(log)}</div>
                          <Tag tone={actionTone(log.action)}>{log.action}</Tag>
                        </td>
                        <td class="mono soft" data-label="Resource">{log.resource_type}: {log.resource_id}</td>
                        <td class="mono soft" data-label="Request">{log.request_id}</td>
                        <td class="soft" data-label="When" title={formatDate(log.created_at)}>{relative(log.created_at)}</td>
                      </tr>
                      <Show when={expanded() === log.id && Object.keys(log.metadata ?? {}).length > 0}>
                        <tr>
                          <td colSpan={5} class="inset">
                            <pre class="block">{JSON.stringify(log.metadata, null, 2)}</pre>
                          </td>
                        </tr>
                      </Show>
                    </>
                  )}
                </For>
              </Table>
              <Show when={totalPages() > 1}>
                <div class="plate-foot">
                  <span>Page {currentPage()} of {totalPages()}</span>
                  <div class="actions">
                    <Button small disabled={currentPage() <= 1} onClick={() => setOffset(Math.max(0, offset() - PAGE_SIZE))}>Previous</Button>
                    <Button small disabled={!page.data()?.has_more} onClick={() => setOffset(offset() + PAGE_SIZE)}>Next</Button>
                  </div>
                </div>
              </Show>
            </Show>
          </Show>
        </Show>
      </Plate>
    </>
  );
}
