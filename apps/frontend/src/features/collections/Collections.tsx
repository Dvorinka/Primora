import { CollectionsService, type Collection, type Document } from "@grille/api-client";
import { For, Show, createMemo, createSignal } from "solid-js";
import { api, createFetch } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { documentQueryError } from "../../lib/documentQuery";
import { formatDate, relative } from "../../lib/format";
import { applySlugField } from "../../lib/slug";
import { Button, DeleteButton, Input, Textarea } from "../../ui/controls";
import { IconEdit, IconPlus } from "../../ui/icons";
import { Empty, Failed, Listing, PageIntro, Plate, Sheet, SheetForm, Table } from "../../ui/layout";

function documentLabel(data: Record<string, unknown>): string {
  for (const key of ["title", "name", "slug"]) {
    const value = data[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

export function Collections() {
  const ws = useWorkspace();
  const projectId = ws.project()!.id;

  const [selectedID, setSelectedID] = createSignal<string>();
  const [draftFilter, setDraftFilter] = createSignal("");
  const [draftOrder, setDraftOrder] = createSignal("");
  const [query, setQuery] = createSignal({ filter: "", order: "" });
  const [queryError, setQueryError] = createSignal("");

  const [createOpen, setCreateOpen] = createSignal(false);
  const [editOpen, setEditOpen] = createSignal(false);
  const [newForm, setNewForm] = createSignal({ name: "", slug: "", description: "" });
  const [editForm, setEditForm] = createSignal({ name: "", slug: "", description: "", schema: "{}" });

  const [docOpen, setDocOpen] = createSignal(false);
  const [editingDoc, setEditingDoc] = createSignal<Document>();
  const [docJson, setDocJson] = createSignal("{\n  \n}");
  const [docError, setDocError] = createSignal("");

  const collections = createFetch(
    () => projectId,
    async (id) => (await api(CollectionsService).listCollections({ projectId: id })).items,
    { keep: true },
  );

  const active = createMemo(() => {
    const list = collections.data() ?? [];
    return list.find((item) => item.id === selectedID()) ?? list[0];
  });

  const documents = createFetch(
    () => (active() ? { id: active()!.id, filter: query().filter, order: query().order } : undefined),
    async ({ id, filter, order }) =>
      (
        await api(CollectionsService).listDocuments({
          collectionId: id,
          limit: 50,
          filter: filter || undefined,
          order: order || undefined,
        })
      ).items,
  );

  const selectCollection = (col: Collection) => {
    setSelectedID(col.id);
    setDraftFilter("");
    setDraftOrder("");
    setQuery({ filter: "", order: "" });
    setQueryError("");
  };

  const applyQuery = (event: SubmitEvent) => {
    event.preventDefault();
    const filter = draftFilter().trim();
    const order = draftOrder().trim();
    const problem = documentQueryError(filter, order);
    if (problem) {
      setQueryError(problem);
      return;
    }
    setQueryError("");
    setQuery({ filter, order });
  };

  const clearQuery = () => {
    setDraftFilter("");
    setDraftOrder("");
    setQueryError("");
    setQuery({ filter: "", order: "" });
  };

  const createCollection = async () => {
    const f = newForm();
    const ok = await ws.act("col-create", `Created collection ${f.name.trim()}`, async () => {
      const created = await api(CollectionsService).createCollection({
        projectId,
        requestBody: {
          name: f.name.trim(),
          slug: f.slug.trim(),
          description: f.description.trim() || undefined,
          schema: {},
        },
      });
      setSelectedID(created.id);
    });
    if (!ok) return;
    setCreateOpen(false);
    setNewForm({ name: "", slug: "", description: "" });
    await collections.reload();
  };

  const openEdit = (col: Collection) => {
    setEditForm({
      name: col.name,
      slug: col.slug,
      description: col.description ?? "",
      schema: JSON.stringify(col.schema ?? {}, null, 2),
    });
    setEditOpen(true);
  };

  const saveCollection = async () => {
    const col = active();
    if (!col) return;
    let schema: Record<string, unknown> = {};
    try {
      const parsed: unknown = JSON.parse(editForm().schema || "{}");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return void ws.fail("Schema must be a JSON object.");
      }
      schema = parsed as Record<string, unknown>;
    } catch {
      return void ws.fail("Schema is not valid JSON.");
    }
    const ok = await ws.act("col-update", `Updated ${editForm().name.trim()}`, () =>
      api(CollectionsService).updateCollection({
        projectId,
        collectionId: col.id,
        requestBody: {
          name: editForm().name.trim(),
          description: editForm().description.trim() || null,
          schema,
        },
      }),
    );
    if (!ok) return;
    setEditOpen(false);
    await collections.reload();
  };

  const removeCollection = async (col: Collection) => {
    const ok = await ws.act(`col-del-${col.id}`, `Deleted collection ${col.name}`, () =>
      api(CollectionsService).deleteCollection({ projectId, collectionId: col.id }),
    );
    if (!ok) return;
    if (selectedID() === col.id) setSelectedID(undefined);
    await collections.reload();
  };

  const openNewDoc = () => {
    setEditingDoc(undefined);
    setDocJson("{\n  \n}");
    setDocError("");
    setDocOpen(true);
  };

  const openEditDoc = (doc: Document) => {
    setEditingDoc(doc);
    setDocJson(JSON.stringify(doc.data, null, 2));
    setDocError("");
    setDocOpen(true);
  };

  const saveDoc = async () => {
    const col = active();
    if (!col) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(docJson());
    } catch {
      return void setDocError("Invalid JSON. Check syntax and try again.");
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return void setDocError("Document data must be a JSON object.");
    }
    const doc = editingDoc();
    const ok = await ws.act("doc-save", doc ? "Updated document" : "Created document", () =>
      doc
        ? api(CollectionsService).updateDocument({
            collectionId: col.id,
            documentId: doc.id,
            requestBody: { data: parsed as Record<string, unknown> },
          })
        : api(CollectionsService).createDocument({
            collectionId: col.id,
            requestBody: { data: parsed as Record<string, unknown> },
          }),
    );
    if (!ok) return;
    setDocOpen(false);
    await documents.reload();
  };

  const deleteDoc = async (doc: Document) => {
    const col = active();
    if (!col) return;
    const ok = await ws.act("doc-del", "Deleted document", () =>
      api(CollectionsService).deleteDocument({ collectionId: col.id, documentId: doc.id }),
    );
    if (!ok) return;
    setDocOpen(false);
    await documents.reload();
  };

  return (
    <>
      <PageIntro
        actions={
          <Show when={ws.canWrite()}>
            <Button tone="primary" onClick={() => setCreateOpen(true)}><IconPlus />New collection</Button>
          </Show>
        }
      >
        Schema-flexible JSON documents backed by Postgres JSONB. Filter and order with PostgREST-style expressions such as <code>status.eq.published</code> and <code>views.desc</code>.
      </PageIntro>

      <div class="split">
        <Plate title="Collections">
          <Listing from={collections} empty={<Empty title="No collections yet">Create a collection to start storing JSON documents.</Empty>}>
            {(items) => (
              <div class="picker">
                <For each={items()}>
                  {(col) => (
                    <button type="button" aria-current={col.id === active()?.id ? "true" : undefined} onClick={() => selectCollection(col)}>
                      <span>{col.name}</span>
                      <code class="soft">{col.slug}</code>
                    </button>
                  )}
                </For>
              </div>
            )}
          </Listing>
        </Plate>

        <Show
          when={active()}
          fallback={
            <Plate>
              <Empty title="Select a collection">Choose a collection on the left, or create a new one.</Empty>
            </Plate>
          }
        >
          {(col) => (
            <Plate
              title={col().name}
              note={
                <>
                  <code>{col().slug}</code>
                  <Show when={col().description}> - {col().description}</Show>
                </>
              }
              actions={
                <Show when={ws.canWrite()}>
                  <Button small onClick={() => openEdit(col())}><IconEdit />Settings</Button>
                  <DeleteButton label={`Delete ${col().name}`} onConfirm={() => void removeCollection(col())} />
                  <Button small tone="primary" onClick={openNewDoc}><IconPlus />New document</Button>
                </Show>
              }
            >
              <form class="toolbar" onSubmit={applyQuery}>
                <Input
                  label="Filter"
                  data-testid="document-filter"
                  placeholder="status.eq.published"
                  value={draftFilter()}
                  onInput={(e) => setDraftFilter(e.currentTarget.value)}
                />
                <Input
                  label="Order"
                  data-testid="document-order"
                  placeholder="views.desc"
                  value={draftOrder()}
                  onInput={(e) => setDraftOrder(e.currentTarget.value)}
                />
                <Button type="submit" data-testid="document-query-apply">Apply</Button>
                <Show when={query().filter || query().order || draftFilter() || draftOrder()}>
                  <Button tone="quiet" onClick={clearQuery}>Clear</Button>
                </Show>
              </form>
              <Show when={queryError()}>
                <div class="plate-body"><Failed text={queryError()} /></div>
              </Show>

              <Listing
                from={documents}
                empty={
                  <Empty title={query().filter || query().order ? "No documents match this query" : "No documents yet"}>
                    {query().filter || query().order ? "Adjust or clear the filter to see all documents." : "Create a JSON object to store the first record."}
                  </Empty>
                }
              >
                {(items) => (
                  <Table label="Documents" columns={["Document", "Preview", "Updated"]}>
                    <For each={items()}>
                      {(doc) => {
                        const label = documentLabel(doc.data);
                        return (
                          <tr class="pick" onClick={() => openEditDoc(doc)}>
                            <td class="name">
                              <span class={label ? undefined : "mono"}>{label || doc.id}</span>
                              <Show when={label}><p class="mono soft">{doc.id}</p></Show>
                            </td>
                            <td class="mono soft" data-label="Preview" style="max-width:22rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                              {JSON.stringify(doc.data)}
                            </td>
                            <td class="soft" data-label="Updated" title={formatDate(doc.updated_at)}>{relative(doc.updated_at)}</td>
                          </tr>
                        );
                      }}
                    </For>
                  </Table>
                )}
              </Listing>
            </Plate>
          )}
        </Show>
      </div>

      <Sheet open={createOpen()} onClose={() => setCreateOpen(false)} title="Create collection" note="Collections store JSON documents scoped to this project.">
        <SheetForm submit="Create collection" busy={ws.busy("col-create")} disabled={!newForm().name.trim() || !newForm().slug.trim()} onSubmit={() => void createCollection()} onCancel={() => setCreateOpen(false)}>
          <Input label="Name" placeholder="Posts" required value={newForm().name} onInput={(e) => setNewForm((f) => applySlugField(f, "name", e.currentTarget.value))} />
          <Input label="Slug" class="code" placeholder="posts" required value={newForm().slug} onInput={(e) => setNewForm((f) => applySlugField(f, "slug", e.currentTarget.value))} />
          <Input label="Description (optional)" value={newForm().description} onInput={(e) => setNewForm((f) => ({ ...f, description: e.currentTarget.value }))} />
        </SheetForm>
      </Sheet>

      <Sheet open={editOpen()} onClose={() => setEditOpen(false)} title="Collection settings">
        <SheetForm submit="Save changes" busy={ws.busy("col-update")} onSubmit={() => void saveCollection()} onCancel={() => setEditOpen(false)}>
          <Input label="Name" required value={editForm().name} onInput={(e) => setEditForm((f) => ({ ...f, name: e.currentTarget.value }))} />
          <Input label="Slug" class="code" disabled value={editForm().slug} hint="Collection slugs stay fixed after creation." />
          <Input label="Description" value={editForm().description} onInput={(e) => setEditForm((f) => ({ ...f, description: e.currentTarget.value }))} />
          <Textarea label="JSON Schema (optional)" class="code" rows={8} spellcheck={false} value={editForm().schema} onInput={(e) => setEditForm((f) => ({ ...f, schema: e.currentTarget.value }))} />
        </SheetForm>
      </Sheet>

      <Sheet open={docOpen()} onClose={() => setDocOpen(false)} title={editingDoc() ? "Edit document" : "New document"} wide>
        <SheetForm
          submit={editingDoc() ? "Save changes" : "Create document"}
          busy={ws.busy("doc-save")}
          disabled={!ws.canWrite()}
          onSubmit={() => void saveDoc()}
          onCancel={() => setDocOpen(false)}
          extra={
            <Show when={editingDoc() && ws.canWrite()}>
              <DeleteButton text="Delete" label="Delete document" onConfirm={() => void deleteDoc(editingDoc()!)} />
            </Show>
          }
        >
          <Show when={editingDoc()}>
            <p class="hint mono">{editingDoc()!.id} - created {formatDate(editingDoc()!.created_at)}</p>
          </Show>
          <Textarea
            label="Document data (JSON)"
            class="code"
            rows={14}
            spellcheck={false}
            required
            value={docJson()}
            onInput={(e) => {
              setDocJson(e.currentTarget.value);
              setDocError("");
            }}
          />
          <Show when={docError()}><p class="failed" role="alert">{docError()}</p></Show>
        </SheetForm>
      </Sheet>
    </>
  );
}
