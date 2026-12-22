import {
  CreateBucketRequest,
  OpenAPI,
  PresignObjectRequest,
  StorageService,
  type Bucket,
  type BucketObject,
  type PresignedURL,
} from "@grille/api-client";
import { For, Show, createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import { api, createFetch } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { Decipher } from "../../cipher/Decipher";
import { errorMessage } from "../../lib/api";
import { formatBytes, formatDate, plural, relative } from "../../lib/format";
import { applySlugField } from "../../lib/slug";
import { Button, CopyButton, DeleteButton, Input, Select } from "../../ui/controls";
import { IconDownload, IconEdit, IconPlus, IconUpload } from "../../ui/icons";
import { Empty, Failed, Listing, Loading, PageIntro, Plate, Sheet, SheetForm, Table, Tag } from "../../ui/layout";

const PAGE_SIZE = 25;
const MAX_TEXT_PREVIEW_BYTES = 512 * 1024;

type PreviewState =
  | { kind: "image"; objectURL: string }
  | { kind: "text"; text: string; truncated: boolean }
  | { kind: "unsupported"; message: string };

export function Storage() {
  const ws = useWorkspace();
  const projectId = ws.project()!.id;

  const [selectedBucketID, setSelectedBucketID] = createSignal<string>();
  const [selectedKey, setSelectedKey] = createSignal<string>();
  const [search, setSearch] = createSignal("");
  const [offset, setOffset] = createSignal(0);
  const [dragging, setDragging] = createSignal(false);

  const [createOpen, setCreateOpen] = createSignal(false);
  const [settingsOpen, setSettingsOpen] = createSignal(false);
  const [newBucket, setNewBucket] = createSignal({ name: "", slug: "", visibility: "private" });
  const [editBucket, setEditBucket] = createSignal({ name: "", slug: "", visibility: "private" });

  const [renameKey, setRenameKey] = createSignal("");
  const [destBucketID, setDestBucketID] = createSignal("");
  const [presigned, setPresigned] = createSignal<PresignedURL>();
  const [presignError, setPresignError] = createSignal("");
  const [preview, setPreview] = createSignal<PreviewState>();
  const [previewLoading, setPreviewLoading] = createSignal(false);

  const buckets = createFetch(
    () => projectId,
    async (id) => (await api(StorageService).listBuckets({ projectId: id })).items,
    { keep: true },
  );

  const activeBucket = createMemo(() => {
    const list = buckets.data() ?? [];
    return list.find((b) => b.id === selectedBucketID()) ?? list[0];
  });

  const objectsPage = createFetch(
    () => (activeBucket() ? { bucketId: activeBucket()!.id, q: search().trim(), offset: offset() } : undefined),
    ({ bucketId, q, offset }) =>
      api(StorageService).listBucketObjects({ bucketId, q: q || undefined, limit: PAGE_SIZE, offset }),
    { keep: true },
  );

  const selectedObject = createMemo(() => (objectsPage.data()?.items ?? []).find((o) => o.object_key === selectedKey()));

  // Load object preview and revoke any created object URL when the selection changes or unmounts.
  createEffect(() => {
    const bucket = activeBucket();
    const obj = selectedObject();
    if (!bucket || !obj) {
      setPreview(undefined);
      return;
    }
    setRenameKey(obj.object_key);
    setDestBucketID(bucket.id);
    setPresigned(undefined);
    setPresignError("");

    let cancelled = false;
    let blobURL: string | undefined;
    setPreviewLoading(true);
    api(StorageService)
      .downloadBucketObject({ bucketId: bucket.id, objectKey: obj.object_key })
      .then(async (blob): Promise<PreviewState> => {
        const declared = (obj.content_type || "").toLowerCase();
        const actual = (blob.type || "").toLowerCase();
        const type = actual && actual !== "application/octet-stream" ? actual : declared || "application/octet-stream";
        if (type.startsWith("image/")) {
          blobURL = URL.createObjectURL(blob);
          return { kind: "image", objectURL: blobURL };
        }
        const textual =
          type.startsWith("text/") ||
          type.includes("json") ||
          type.includes("xml") ||
          type.includes("yaml") ||
          type.includes("javascript") ||
          type.includes("markdown");
        if (!textual) return { kind: "unsupported", message: `No inline preview for ${obj.content_type || "this file type"}.` };
        if (obj.size_bytes > MAX_TEXT_PREVIEW_BYTES) {
          return { kind: "unsupported", message: `Preview disabled above ${formatBytes(MAX_TEXT_PREVIEW_BYTES)}.` };
        }
        const text = await blob.text();
        return { kind: "text", text: text.slice(0, 12000), truncated: text.length > 12000 };
      })
      .then((next) => {
        if (!cancelled) setPreview(next);
        else if (blobURL) URL.revokeObjectURL(blobURL);
      })
      .catch((cause) => {
        if (!cancelled) setPreview({ kind: "unsupported", message: errorMessage(cause, "Could not load preview.") });
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });

    onCleanup(() => {
      cancelled = true;
      if (blobURL) URL.revokeObjectURL(blobURL);
    });
  });

  const selectBucket = (bucket: Bucket) => {
    setSelectedBucketID(bucket.id);
    setSelectedKey(undefined);
    setSearch("");
    setOffset(0);
  };

  const createBucket = async () => {
    const f = newBucket();
    const ok = await ws.act("bucket-create", `Created bucket ${f.name.trim()}`, async () => {
      const created = await api(StorageService).createBucket({
        projectId,
        requestBody: {
          name: f.name.trim(),
          slug: f.slug.trim(),
          visibility: f.visibility as CreateBucketRequest.visibility,
        },
      });
      setSelectedBucketID(created.id);
    });
    if (!ok) return;
    setCreateOpen(false);
    setNewBucket({ name: "", slug: "", visibility: "private" });
    await buckets.reload();
  };

  const openSettings = (bucket: Bucket) => {
    setEditBucket({ name: bucket.name, slug: bucket.slug, visibility: bucket.visibility });
    setSettingsOpen(true);
  };

  const saveBucket = async () => {
    const bucket = activeBucket();
    if (!bucket) return;
    const f = editBucket();
    const ok = await ws.act("bucket-update", `Updated bucket ${f.name.trim()}`, () =>
      api(StorageService).updateBucket({
        bucketId: bucket.id,
        requestBody: {
          name: f.name.trim(),
          slug: f.slug.trim(),
          visibility: f.visibility as CreateBucketRequest.visibility,
        },
      }),
    );
    if (!ok) return;
    setSettingsOpen(false);
    await buckets.reload();
  };

  const removeBucket = async () => {
    const bucket = activeBucket();
    if (!bucket) return;
    const ok = await ws.act("bucket-del", `Deleted bucket ${bucket.name}`, () =>
      api(StorageService).deleteBucket({ bucketId: bucket.id }),
    );
    if (!ok) return;
    setSettingsOpen(false);
    setSelectedBucketID(undefined);
    setSelectedKey(undefined);
    await buckets.reload();
  };

  const upload = async (files: FileList | null) => {
    const file = files?.[0];
    const bucket = activeBucket();
    if (!file || !bucket) return;
    const ok = await ws.act("obj-upload", `Uploaded ${file.name}`, () =>
      api(StorageService).uploadBucketObject({
        bucketId: bucket.id,
        formData: { objectKey: file.name, file },
      }),
    );
    if (ok) await objectsPage.reload();
  };

  const download = async (bucket: Bucket, obj: BucketObject) => {
    await ws.act("obj-dl", "", async () => {
      const blob = await api(StorageService).downloadBucketObject({ bucketId: bucket.id, objectKey: obj.object_key });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = obj.object_key.split("/").pop() || obj.object_key;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  };

  const presign = async (bucket: Bucket, obj: BucketObject, op: PresignObjectRequest.op) => {
    setPresignError("");
    setPresigned(undefined);
    try {
      const result = await api(StorageService).presignBucketObject({
        bucketId: bucket.id,
        requestBody: { key: obj.object_key, op, ttl_seconds: 900 },
      });
      setPresigned(result);
    } catch (cause) {
      setPresignError(errorMessage(cause, "Presigned URLs require BACKEND_STORAGE_DRIVER=s3."));
    }
  };

  const moveObject = async () => {
    const bucket = activeBucket();
    const obj = selectedObject();
    if (!bucket || !obj || !renameKey().trim()) return;
    const ok = await ws.act("obj-move", `Moved ${obj.object_key}`, () =>
      api(StorageService).updateBucketObject({
        bucketId: bucket.id,
        objectKey: obj.object_key,
        requestBody: {
          newObjectKey: renameKey().trim(),
          destinationBucketId: destBucketID() || bucket.id,
        },
      }),
    );
    if (!ok) return;
    setSelectedKey(renameKey().trim());
    await objectsPage.reload();
  };

  const copyObject = async () => {
    const bucket = activeBucket();
    const obj = selectedObject();
    if (!bucket || !obj || !renameKey().trim()) return;
    const ok = await ws.act("obj-copy", `Copied ${obj.object_key}`, () =>
      api(StorageService).copyBucketObject({
        bucketId: bucket.id,
        requestBody: {
          objectKey: obj.object_key,
          newObjectKey: renameKey().trim(),
          destinationBucketId: destBucketID() || bucket.id,
        },
      }),
    );
    if (ok) await objectsPage.reload();
  };

  const deleteObject = async (bucket: Bucket, obj: BucketObject) => {
    const ok = await ws.act("obj-del", `Deleted ${obj.object_key}`, () =>
      api(StorageService).deleteBucketObject({ bucketId: bucket.id, objectKey: obj.object_key }),
    );
    if (!ok) return;
    setSelectedKey(undefined);
    await objectsPage.reload();
  };

  const publicURL = (bucket: Bucket, obj: BucketObject) =>
    `${OpenAPI.BASE}/buckets/${encodeURIComponent(bucket.id)}/objects/${encodeURIComponent(obj.object_key)}`;

  const total = () => objectsPage.data()?.total ?? 0;
  const currentPage = () => Math.floor(offset() / PAGE_SIZE) + 1;
  const totalPages = () => Math.max(1, Math.ceil(total() / PAGE_SIZE));

  return (
    <>
      <PageIntro
        actions={
          <Show when={ws.canWrite()}>
            <Button tone="primary" onClick={() => setCreateOpen(true)}><IconPlus />New bucket</Button>
          </Show>
        }
      >
        Object storage on local disk or any S3-compatible store. With S3 enabled, mint short-lived presigned URLs so large transfers skip the backend.
      </PageIntro>

      <div class="split">
        <Plate title="Buckets">
          <Listing from={buckets} empty={<Empty title="No buckets yet">Create a public or private bucket to store files.</Empty>}>
            {(items) => (
              <div class="picker">
                <For each={items()}>
                  {(bucket) => (
                    <button type="button" aria-current={bucket.id === activeBucket()?.id ? "true" : undefined} onClick={() => selectBucket(bucket)}>
                      <span>{bucket.name}</span>
                      <Tag tone={bucket.visibility === "public" ? "ok" : "plain"}>{bucket.visibility}</Tag>
                    </button>
                  )}
                </For>
              </div>
            )}
          </Listing>
        </Plate>

        <Show
          when={activeBucket()}
          fallback={
            <Plate>
              <Empty title="Select a bucket">Choose a bucket on the left to browse, upload, and inspect objects.</Empty>
            </Plate>
          }
        >
          {(bucket) => (
            <div class="grid gap-4 min-w-0">
              <Plate
                title={
                  <span class="flex items-center gap-2 flex-wrap">
                    {bucket().name}
                    <Tag tone={bucket().visibility === "public" ? "ok" : "plain"}>{bucket().visibility}</Tag>
                  </span>
                }
                note={<><code>{bucket().slug}</code> - {plural(total(), "object")}</>}
                actions={
                  <Show when={ws.canWrite()}>
                    <Button small onClick={() => openSettings(bucket())}><IconEdit />Settings</Button>
                    <label class="btn btn-primary btn-small" style={{ cursor: "pointer" }}>
                      <IconUpload />
                      Upload
                      <input type="file" class="sr-only" onChange={(e) => void upload(e.currentTarget.files)} />
                    </label>
                  </Show>
                }
              >
                <Show when={ws.canWrite()}>
                  <div class="plate-body pb-3">
                    <div
                      class="drop"
                      data-over={dragging() ? "" : undefined}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragging(false);
                        void upload(e.dataTransfer?.files ?? null);
                      }}
                    >
                      Drop a file here to upload it to <code>{bucket().slug}</code>
                    </div>
                  </div>
                </Show>

                <div class="toolbar">
                  <Input
                    label="Filter objects"
                    hideLabel
                    placeholder="Filter by key or content type"
                    value={search()}
                    onInput={(e) => {
                      setSearch(e.currentTarget.value);
                      setOffset(0);
                    }}
                  />
                </div>

                <Show when={!objectsPage.error()} fallback={<div class="plate-body"><Failed text={objectsPage.error()} retry={objectsPage.reload} /></div>}>
                  <Show when={objectsPage.data()} fallback={<Loading rows={4} />}>
                    {(page) => (
                      <Show
                        when={page().items.length > 0}
                        fallback={<Empty title="This bucket is empty">Upload a file or adjust the filter.</Empty>}
                      >
                        <Table label="Objects" columns={["Key", "Type", "Size", "Created"]}>
                          <For each={page().items}>
                            {(obj) => (
                              <tr
                                class="pick"
                                aria-selected={obj.object_key === selectedKey() ? "true" : undefined}
                                onClick={() => setSelectedKey(obj.object_key)}
                              >
                                <td class="mono name">{obj.object_key}</td>
                                <td class="soft" data-label="Type">{obj.content_type}</td>
                                <td class="mono soft" data-label="Size">{formatBytes(obj.size_bytes)}</td>
                                <td class="soft" data-label="Created" title={formatDate(obj.created_at)}>{relative(obj.created_at)}</td>
                              </tr>
                            )}
                          </For>
                        </Table>
                        <Show when={totalPages() > 1}>
                          <div class="plate-foot">
                            <span>Page {currentPage()} of {totalPages()}</span>
                            <div class="actions">
                              <Button small disabled={currentPage() <= 1} onClick={() => setOffset(Math.max(0, offset() - PAGE_SIZE))}>Previous</Button>
                              <Button small disabled={!page().has_more} onClick={() => setOffset(offset() + PAGE_SIZE)}>Next</Button>
                            </div>
                          </div>
                        </Show>
                      </Show>
                    )}
                  </Show>
                </Show>
              </Plate>

              <Show when={selectedObject()}>
                {(obj) => (
                  <Plate
                    title={<code class="break-all">{obj().object_key}</code>}
                    note={`${obj().content_type} - ${formatBytes(obj().size_bytes)} - sha256 ${obj().checksum_sha256.slice(0, 12)}`}
                    actions={
                      <>
                        <Button small busy={ws.busy("obj-dl")} onClick={() => void download(bucket(), obj())}><IconDownload />Download</Button>
                        <Show when={bucket().visibility === "public"}>
                          <CopyButton text={publicURL(bucket(), obj())} label="Copy public URL">Copy URL</CopyButton>
                        </Show>
                        <Button small onClick={() => void presign(bucket(), obj(), PresignObjectRequest.op.DOWNLOAD)}>Presign GET</Button>
                        <Show when={ws.canWrite()}>
                          <Button small onClick={() => void presign(bucket(), obj(), PresignObjectRequest.op.UPLOAD)}>Presign PUT</Button>
                          <DeleteButton label={`Delete ${obj().object_key}`} onConfirm={() => void deleteObject(bucket(), obj())} />
                        </Show>
                      </>
                    }
                  >
                    <div class="plate-body grid gap-4">
                      <Show when={presignError()}><Failed text={presignError()} /></Show>
                      <Show when={presigned()}>
                        {(p) => (
                          <div class="grid gap-2">
                            <div class="flex items-center justify-between gap-2 flex-wrap">
                              <span class="hint">Presigned <code>{p().method}</code> URL, expires {formatDate(p().expires_at)}</span>
                              <CopyButton text={p().url} label="Copy presigned URL">Copy</CopyButton>
                            </div>
                            <p class="secret"><Decipher text={p().url} duration={360} /></p>
                          </div>
                        )}
                      </Show>

                      <div class="halves">
                        <div class="grid gap-2 min-w-0">
                          <h3 class="text-[0.8125rem] font-semibold">Preview</h3>
                          <div class="preview-box">
                            <Show when={!previewLoading()} fallback={<Loading rows={3} />}>
                              <Show
                                when={preview()?.kind === "image"}
                                fallback={
                                  <Show
                                    when={preview()?.kind === "text"}
                                    fallback={
                                      <p class="soft text-sm">
                                        {preview()?.kind === "unsupported" ? (preview() as { message: string }).message : "No preview."}
                                      </p>
                                    }
                                  >
                                    <pre class="block w-full">{(preview() as { text: string }).text}</pre>
                                  </Show>
                                }
                              >
                                <img src={(preview() as { objectURL: string }).objectURL} alt={obj().object_key} />
                              </Show>
                            </Show>
                          </div>
                        </div>

                        <Show when={ws.canWrite()}>
                          <div class="grid gap-3 min-w-0 content-start">
                            <h3 class="text-[0.8125rem] font-semibold">Rename, move, or copy</h3>
                            <Input label="Object key" class="code" value={renameKey()} onInput={(e) => setRenameKey(e.currentTarget.value)} />
                            <Select
                              label="Destination bucket"
                              value={destBucketID()}
                              options={(buckets.data() ?? []).map((b) => ({ value: b.id, label: b.name }))}
                              onPick={setDestBucketID}
                            />
                            <div class="actions">
                              <Button busy={ws.busy("obj-move")} onClick={() => void moveObject()}>Move / rename</Button>
                              <Button tone="quiet" busy={ws.busy("obj-copy")} onClick={() => void copyObject()}>Copy</Button>
                            </div>
                          </div>
                        </Show>
                      </div>
                    </div>
                  </Plate>
                )}
              </Show>
            </div>
          )}
        </Show>
      </div>

      <Sheet open={createOpen()} onClose={() => setCreateOpen(false)} title="Create bucket" note="Metadata lives in Postgres; bytes go to local disk or S3.">
        <SheetForm submit="Create bucket" busy={ws.busy("bucket-create")} disabled={!newBucket().name.trim() || !newBucket().slug.trim()} onSubmit={() => void createBucket()} onCancel={() => setCreateOpen(false)}>
          <Input label="Name" placeholder="User avatars" required value={newBucket().name} onInput={(e) => setNewBucket((f) => applySlugField(f, "name", e.currentTarget.value))} />
          <Input label="Slug" class="code" placeholder="avatars" required value={newBucket().slug} onInput={(e) => setNewBucket((f) => applySlugField(f, "slug", e.currentTarget.value))} />
          <Select
            label="Visibility"
            value={newBucket().visibility}
            options={[
              { value: "private", label: "private - authenticated download only" },
              { value: "public", label: "public - anyone with the URL can download" },
            ]}
            onPick={(visibility) => setNewBucket((f) => ({ ...f, visibility }))}
          />
        </SheetForm>
      </Sheet>

      <Sheet open={settingsOpen()} onClose={() => setSettingsOpen(false)} title="Bucket settings">
        <SheetForm
          submit="Save changes"
          busy={ws.busy("bucket-update")}
          onSubmit={() => void saveBucket()}
          onCancel={() => setSettingsOpen(false)}
          extra={<DeleteButton text="Delete bucket" label="Delete bucket" onConfirm={() => void removeBucket()} />}
        >
          <Input label="Name" required value={editBucket().name} onInput={(e) => setEditBucket((f) => ({ ...f, name: e.currentTarget.value }))} />
          <Input label="Slug" class="code" required value={editBucket().slug} onInput={(e) => setEditBucket((f) => ({ ...f, slug: e.currentTarget.value }))} />
          <Select label="Visibility" value={editBucket().visibility} options={["private", "public"]} onPick={(visibility) => setEditBucket((f) => ({ ...f, visibility }))} />
        </SheetForm>
      </Sheet>
    </>
  );
}
