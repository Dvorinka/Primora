import { ProjectsService, type Project } from "@grille/api-client";
import { For, Show, createSignal } from "solid-js";
import { api } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { applySlugField } from "../../lib/slug";
import { Button, Input, Textarea } from "../../ui/controls";
import { IconEdit, IconPlus } from "../../ui/icons";
import { Empty, PageIntro, Plate, Sheet, SheetForm, Table, Tag } from "../../ui/layout";

export function Projects() {
  const ws = useWorkspace();

  const [createOpen, setCreateOpen] = createSignal(false);
  const [editOpen, setEditOpen] = createSignal(false);
  const [deleteOpen, setDeleteOpen] = createSignal(false);
  const [createForm, setCreateForm] = createSignal({ name: "", slug: "", description: "" });
  const [editForm, setEditForm] = createSignal({
    name: "",
    slug: "",
    description: "",
    retentionEvents: "90",
    retentionAudit: "90",
    retentionWebhook: "90",
  });

  const active = () => ws.project();

  const openEdit = (project: Project) => {
    setEditForm({
      name: project.name,
      slug: project.slug,
      description: project.description ?? "",
      retentionEvents: String(project.retention_events_days ?? 90),
      retentionAudit: String(project.retention_audit_days ?? 90),
      retentionWebhook: String(project.retention_webhook_days ?? 90),
    });
    setEditOpen(true);
  };

  const createProject = async () => {
    const orgId = ws.org()?.id;
    if (!orgId) return void ws.fail("Create an organization in Settings first.");
    const f = createForm();
    const ok = await ws.act("proj-create", `Created project ${f.name.trim()}`, async () => {
      const created = await api(ProjectsService).createProject({
        organizationId: orgId,
        requestBody: {
          name: f.name.trim(),
          slug: f.slug.trim(),
          description: f.description.trim() || undefined,
        },
      });
      await ws.reload();
      ws.selectProject(created.id);
    });
    if (!ok) return;
    setCreateOpen(false);
    setCreateForm({ name: "", slug: "", description: "" });
    ws.go("dashboard");
  };

  const saveProject = async () => {
    const project = active();
    if (!project) return;
    const f = editForm();
    const clampDays = (raw: string) => Math.max(0, Math.min(3650, parseInt(raw, 10) || 0));
    const ok = await ws.act("proj-save", `Updated ${f.name.trim()}`, () =>
      api(ProjectsService).updateProject({
        projectId: project.id,
        requestBody: {
          name: f.name.trim(),
          slug: f.slug.trim(),
          description: f.description.trim() || null,
          retention_events_days: clampDays(f.retentionEvents),
          retention_audit_days: clampDays(f.retentionAudit),
          retention_webhook_days: clampDays(f.retentionWebhook),
        },
      }),
    );
    if (!ok) return;
    setEditOpen(false);
    await ws.reload();
  };

  const deleteProject = async () => {
    const project = active();
    if (!project) return;
    const ok = await ws.act("proj-del", `Deleted project ${project.name}`, () =>
      api(ProjectsService).deleteProject({ projectId: project.id }),
    );
    if (!ok) return;
    setDeleteOpen(false);
    await ws.reload();
  };

  return (
    <>
      <PageIntro
        actions={
          <Show when={ws.org()}>
            <Button tone="primary" onClick={() => setCreateOpen(true)}><IconPlus />New project</Button>
          </Show>
        }
      >
        Projects isolate data, files, secrets, schedules, telemetry, and agent keys inside an organization.
      </PageIntro>

      <Plate title={ws.org() ? `Projects in ${ws.org()!.name}` : "Projects"}>
        <Show
          when={ws.projects().length > 0}
          fallback={
            <Empty
              title="No projects yet"
              action={ws.org() ? <Button tone="primary" onClick={() => setCreateOpen(true)}>Create the first project</Button> : undefined}
            >
              {ws.org() ? "Create a project to unlock storage, collections, functions, vault, and keys." : "Create an organization in Settings first."}
            </Empty>
          }
        >
          <Table label="Projects" columns={["Name", "Slug", "Role", "Status", ""]}>
            <For each={ws.projects()}>
              {(project) => (
                <tr
                  class="pick"
                  aria-selected={project.id === active()?.id ? "true" : undefined}
                  onClick={() => {
                    ws.selectProject(project.id);
                    ws.go("dashboard");
                  }}
                >
                  <td class="name">
                    {project.name}
                    <Show when={project.description}><p class="soft font-normal">{project.description}</p></Show>
                  </td>
                  <td class="mono soft" data-label="Slug">{project.slug}</td>
                  <td data-label="Role"><Tag>{project.membership_role ?? "member"}</Tag></td>
                  <td data-label="Status">
                    <Show when={project.id === active()?.id}><Tag tone="lit">active</Tag></Show>
                  </td>
                  <td class="act">
                    <Button
                      small
                      onClick={(e) => {
                        e.stopPropagation();
                        ws.selectProject(project.id);
                        openEdit(project);
                      }}
                    >
                      <IconEdit />Edit
                    </Button>
                  </td>
                </tr>
              )}
            </For>
          </Table>
        </Show>
      </Plate>

      <Show when={active()}>
        {(project) => (
          <Plate
            title={`Active project: ${project().name}`}
            note="Edit retention windows (0 disables sweeping, max 3650 days) or configure agent access."
          >
            <div class="plate-body flex flex-wrap gap-2">
              <Button onClick={() => ws.go("agents")}>Set up agents</Button>
              <Show when={ws.canAdmin()}>
                <Button onClick={() => openEdit(project())}><IconEdit />Edit &amp; retention</Button>
                <Button tone="danger" onClick={() => setDeleteOpen(true)}>Delete project</Button>
              </Show>
            </div>
          </Plate>
        )}
      </Show>

      <Sheet open={createOpen()} onClose={() => setCreateOpen(false)} title="Create project">
        <SheetForm submit="Create project" busy={ws.busy("proj-create")} disabled={!createForm().name.trim() || !createForm().slug.trim()} onSubmit={() => void createProject()} onCancel={() => setCreateOpen(false)}>
          <Input label="Name" placeholder="Production API" required value={createForm().name} onInput={(e) => setCreateForm((f) => applySlugField(f, "name", e.currentTarget.value))} />
          <Input label="Slug" class="code" placeholder="production-api" required value={createForm().slug} onInput={(e) => setCreateForm((f) => applySlugField(f, "slug", e.currentTarget.value))} />
          <Textarea label="Description (optional)" value={createForm().description} onInput={(e) => setCreateForm((f) => ({ ...f, description: e.currentTarget.value }))} />
        </SheetForm>
      </Sheet>

      <Sheet open={editOpen()} onClose={() => setEditOpen(false)} title="Edit project" wide>
        <SheetForm submit="Save changes" busy={ws.busy("proj-save")} onSubmit={() => void saveProject()} onCancel={() => setEditOpen(false)}>
          <Input label="Name" required value={editForm().name} onInput={(e) => setEditForm((f) => ({ ...f, name: e.currentTarget.value }))} />
          <Input label="Slug" class="code" required value={editForm().slug} onInput={(e) => setEditForm((f) => ({ ...f, slug: e.currentTarget.value }))} />
          <Textarea label="Description" value={editForm().description} onInput={(e) => setEditForm((f) => ({ ...f, description: e.currentTarget.value }))} />
          <div class="field">
            <span class="field-label">Retention (days)</span>
            <p class="hint">Rows older than this are swept hourly. Use 0 to disable.</p>
            <div class="halves">
              <Input label="Telemetry events" type="number" min={0} max={3650} value={editForm().retentionEvents} onInput={(e) => setEditForm((f) => ({ ...f, retentionEvents: e.currentTarget.value }))} />
              <Input label="Audit logs" type="number" min={0} max={3650} value={editForm().retentionAudit} onInput={(e) => setEditForm((f) => ({ ...f, retentionAudit: e.currentTarget.value }))} />
              <Input label="Webhook deliveries" type="number" min={0} max={3650} value={editForm().retentionWebhook} onInput={(e) => setEditForm((f) => ({ ...f, retentionWebhook: e.currentTarget.value }))} />
            </div>
          </div>
        </SheetForm>
      </Sheet>

      <Sheet open={deleteOpen()} onClose={() => setDeleteOpen(false)} title="Delete project">
        <p>
          Deleting <b>{active()?.name}</b> permanently removes its buckets, objects, collections, secrets, keys, and audit history. This cannot be undone.
        </p>
        <div class="sheet-actions">
          <Button tone="quiet" onClick={() => setDeleteOpen(false)}>Cancel</Button>
          <Button tone="danger" busy={ws.busy("proj-del")} onClick={() => void deleteProject()}>Delete permanently</Button>
        </div>
      </Sheet>
    </>
  );
}
