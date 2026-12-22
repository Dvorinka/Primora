import { InstanceService, OrganizationsService, type InstanceSetting } from "@grille/api-client";
import { For, Show, createEffect, createSignal } from "solid-js";
import { api, createFetch } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { applySlugField } from "../../lib/slug";
import { Button, Check, Choice, Input } from "../../ui/controls";
import { IconPlus } from "../../ui/icons";
import { Empty, Failed, Loading, PageIntro, Plate, Sheet, SheetForm, Tag } from "../../ui/layout";

const GROUPS = [
  { prefix: "auth.", title: "Authentication", note: "Who can create accounts on this instance." },
  { prefix: "mail.", title: "Mail", note: "Outgoing email via Resend or SMTP. In-app overrides take precedence over .env." },
  { prefix: "ratelimit.", title: "Rate limits", note: "Requests per minute enforced by the API." },
] as const;

const LABELS: Record<string, string> = {
  "auth.signup_enabled": "Public sign-up",
  "mail.from": "From address",
  "mail.resend_api_key": "Resend API key",
  "mail.smtp_host": "SMTP host",
  "mail.smtp_port": "SMTP port",
  "mail.smtp_user": "SMTP user",
  "mail.smtp_password": "SMTP password",
  "mail.smtp_secure": "SMTP TLS",
  "ratelimit.user_per_minute": "User requests / minute",
  "ratelimit.api_key_per_minute": "API key requests / minute",
};

const settingText = (setting: InstanceSetting) => (setting.value === undefined || setting.value === null ? "" : String(setting.value));

export function Settings() {
  const ws = useWorkspace();
  const [tab, setTab] = createSignal<"organization" | "instance">("organization");
  const [orgForm, setOrgForm] = createSignal({ name: "", slug: "" });
  const [createOpen, setCreateOpen] = createSignal(false);
  const [deleteOpen, setDeleteOpen] = createSignal(false);
  const [newOrg, setNewOrg] = createSignal({ name: "", slug: "" });

  createEffect(() => {
    const org = ws.org();
    if (org) setOrgForm({ name: org.name, slug: org.slug });
  });

  const instanceSettings = createFetch(
    () => (ws.isInstanceAdmin() && tab() === "instance" ? "instance" : undefined),
    async () => (await api(InstanceService).listInstanceSettings()).settings,
    { keep: true },
  );

  const saveOrg = async (e: SubmitEvent) => {
    e.preventDefault();
    const org = ws.org();
    if (!org) return;
    const ok = await ws.act("org-save", `Updated ${orgForm().name.trim()}`, () =>
      api(OrganizationsService).updateOrganization({
        organizationId: org.id,
        requestBody: { name: orgForm().name.trim(), slug: orgForm().slug.trim() },
      }),
    );
    if (ok) await ws.reload();
  };

  const createOrg = async () => {
    const f = newOrg();
    const ok = await ws.act("org-create", `Created organization ${f.name.trim()}`, async () => {
      const created = await api(OrganizationsService).createOrganization({
        requestBody: { name: f.name.trim(), slug: f.slug.trim() },
      });
      await ws.reload();
      ws.selectOrg(created.id);
    });
    if (!ok) return;
    setCreateOpen(false);
    setNewOrg({ name: "", slug: "" });
  };

  const deleteOrg = async () => {
    const org = ws.org();
    if (!org) return;
    const ok = await ws.act("org-del", `Deleted organization ${org.name}`, () =>
      api(OrganizationsService).deleteOrganization({ organizationId: org.id }),
    );
    if (!ok) return;
    setDeleteOpen(false);
    await ws.reload();
  };

  const saveSetting = async (key: string, value: unknown) => {
    const ok = await ws.act(`set-${key}`, `Saved ${key}`, () =>
      api(InstanceService).updateInstanceSetting({ key, requestBody: { value } }),
    );
    if (ok) await instanceSettings.reload();
  };

  const resetSetting = async (key: string) => {
    const ok = await ws.act(`rst-${key}`, `Reset ${key} to env/default`, () =>
      api(InstanceService).deleteInstanceSetting({ key }),
    );
    if (ok) await instanceSettings.reload();
  };

  return (
    <>
      <PageIntro
        actions={<Button onClick={() => setCreateOpen(true)}><IconPlus />New organization</Button>}
      >
        Workspace organization details and instance-wide overrides. API keys now live under <button type="button" class="link" onClick={() => ws.go("agents")}>Agents</button>.
      </PageIntro>

      <Choice
        tabs
        label="Settings sections"
        value={tab()}
        options={[
          { value: "organization", label: "Organization" },
          ...(ws.isInstanceAdmin() ? [{ value: "instance" as const, label: "Instance" }] : []),
        ]}
        onPick={setTab}
      />

      <Show when={tab() === "organization"}>
        <Show
          when={ws.org()}
          fallback={
            <Plate>
              <Empty title="No organization yet" action={<Button tone="primary" onClick={() => setCreateOpen(true)}>Create an organization</Button>}>
                An organization groups projects and team members.
              </Empty>
            </Plate>
          }
        >
          <Plate title="Organization details" note="Rename the active organization or adjust its slug.">
            <form class="plate-body grid gap-4" onSubmit={(e) => void saveOrg(e)}>
              <div class="halves">
                <Input label="Name" required disabled={!ws.canOrg()} value={orgForm().name} onInput={(e) => setOrgForm((f) => ({ ...f, name: e.currentTarget.value }))} />
                <Input label="Slug" class="code" required disabled={!ws.canOrg()} value={orgForm().slug} onInput={(e) => setOrgForm((f) => ({ ...f, slug: e.currentTarget.value }))} />
              </div>
              <div class="actions">
                <Button tone="primary" type="submit" busy={ws.busy("org-save")} disabled={!ws.canOrg()}>Save changes</Button>
                <Show when={!ws.canOrg()}><span class="hint">Owner or admin role required.</span></Show>
              </div>
            </form>
          </Plate>

          <Show when={ws.canOrg()}>
            <Plate title="Danger zone" note="Deleting the organization removes every project, bucket, collection, key, and audit entry inside it.">
              <div class="plate-body">
                <Button tone="danger" onClick={() => setDeleteOpen(true)}>Delete organization</Button>
              </div>
            </Plate>
          </Show>
        </Show>
      </Show>

      <Show when={tab() === "instance" && ws.isInstanceAdmin()}>
        <Show when={!instanceSettings.error()} fallback={<Failed text={instanceSettings.error()} retry={instanceSettings.reload} />}>
          <Show when={instanceSettings.data()} fallback={<Loading rows={5} />}>
            {(rows) => (
              <For each={GROUPS}>
                {(group) => {
                  const items = () => rows().filter((row) => row.key.startsWith(group.prefix));
                  return (
                    <Show when={items().length > 0}>
                      <Plate title={group.title} note={group.note}>
                        <For each={items()}>
                          {(setting) => (
                            <SettingRow
                              setting={setting}
                              busy={ws.busy(`set-${setting.key}`) || ws.busy(`rst-${setting.key}`)}
                              onSave={(val) => void saveSetting(setting.key, val)}
                              onReset={() => void resetSetting(setting.key)}
                            />
                          )}
                        </For>
                      </Plate>
                    </Show>
                  );
                }}
              </For>
            )}
          </Show>
        </Show>
      </Show>

      <Sheet open={createOpen()} onClose={() => setCreateOpen(false)} title="Create organization">
        <SheetForm submit="Create organization" busy={ws.busy("org-create")} disabled={!newOrg().name.trim() || !newOrg().slug.trim()} onSubmit={() => void createOrg()} onCancel={() => setCreateOpen(false)}>
          <Input label="Name" placeholder="Acme Corporation" required value={newOrg().name} onInput={(e) => setNewOrg((f) => applySlugField(f, "name", e.currentTarget.value))} />
          <Input label="Slug" class="code" placeholder="acme-corp" required value={newOrg().slug} onInput={(e) => setNewOrg((f) => applySlugField(f, "slug", e.currentTarget.value))} />
        </SheetForm>
      </Sheet>

      <Sheet open={deleteOpen()} onClose={() => setDeleteOpen(false)} title="Delete organization">
        <p>This permanently deletes <b>{ws.org()?.name}</b> and everything inside it. This cannot be undone.</p>
        <div class="sheet-actions">
          <Button tone="quiet" onClick={() => setDeleteOpen(false)}>Cancel</Button>
          <Button tone="danger" busy={ws.busy("org-del")} onClick={() => void deleteOrg()}>Delete permanently</Button>
        </div>
      </Sheet>
    </>
  );
}

function SettingRow(props: { setting: InstanceSetting; busy: boolean; onSave: (value: unknown) => void; onReset: () => void }) {
  const s = () => props.setting;
  const [draft, setDraft] = createSignal(settingText(props.setting));

  createEffect(() => {
    setDraft(settingText(props.setting));
  });

  const save = () => {
    if (s().type === "int") {
      const n = Number(draft());
      if (!Number.isInteger(n) || n < 0) return;
      props.onSave(n);
      return;
    }
    props.onSave(draft());
  };

  return (
    <div class="setting-row">
      <div class="setting-meta">
        <div class="font-semibold text-sm">{LABELS[s().key] ?? s().key}</div>
        <code class="soft">{s().key}</code>
      </div>
      <Tag tone={s().is_set ? "lit" : s().source === "env" ? "ok" : "plain"}>{s().is_set ? "in-app" : s().source}</Tag>
      <div class="setting-controls">
        <Show
          when={s().type === "bool"}
          fallback={
            <>
              <input
                class="input"
                style="width:12rem"
                type={s().secret ? "password" : s().type === "int" ? "number" : "text"}
                min={s().type === "int" ? 0 : undefined}
                placeholder={s().secret ? (s().is_set ? "sealed (stored)" : "not set") : ""}
                aria-label={LABELS[s().key] ?? s().key}
                value={draft()}
                disabled={props.busy}
                onInput={(e) => setDraft(e.currentTarget.value)}
              />
              <Button small busy={props.busy} disabled={draft() === settingText(s())} onClick={save}>Save</Button>
            </>
          }
        >
          <Check
            label={settingText(s()) === "true" ? "Enabled" : "Disabled"}
            checked={settingText(s()) === "true"}
            disabled={props.busy}
            onChange={(checked) => props.onSave(checked)}
          />
        </Show>
        <Show when={s().is_set}>
          <Button small tone="quiet" busy={props.busy} onClick={props.onReset}>Reset</Button>
        </Show>
      </div>
    </div>
  );
}
