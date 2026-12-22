import { SecretsService } from "@grille/api-client";
import { For, Show, createEffect, createSignal } from "solid-js";
import { api, createFetch } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { Sealed } from "../../cipher/Sealed";
import { formatDate, plural, relative } from "../../lib/format";
import { parseEnv } from "../../lib/env-file";
import { Button, DeleteButton, IconButton, Input, Textarea } from "../../ui/controls";
import { IconCopy, IconEye, IconPlus } from "../../ui/icons";
import { Empty, Listing, PageIntro, Plate, Sheet, SheetForm, Table } from "../../ui/layout";
import { DeviceVault, onDesktop } from "./DeviceVault";

const APP_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const NO_SECRET = { name: "", value: "", url: "", notes: "" };
const NO_LOGIN = { app: "", username: "", password: "", origin: "", notes: "" };

/** Undefined instead of "", so an empty optional field is left out of the request. */
const given = (text: string) => text.trim() || undefined;

export function Vault() {
  const ws = useWorkspace();
  const projectId = ws.project()!.id;
  const [sheet, setSheet] = createSignal<"secret" | "login" | "import">();
  const [secret, setSecret] = createSignal(NO_SECRET);
  const [login, setLogin] = createSignal(NO_LOGIN);
  const [envText, setEnvText] = createSignal("");
  const [opened, setOpened] = createSignal<{ id: string; value: string }>();

  const secrets = createFetch(() => projectId, async (id) => (await api(SecretsService).listProjectSecrets({ projectId: id })).items, { keep: true });
  const logins = createFetch(() => projectId, async (id) => (await api(SecretsService).listProjectLogins({ projectId: id })).items, { keep: true });

  // A name typed into the Line opens the form with everything but the value filled in.
  createEffect(() => {
    const name = ws.secretDraft();
    if (!name) return;
    ws.setSecretDraft(undefined);
    setSecret({ ...NO_SECRET, name });
    setSheet("secret");
  });

  const valueOf = async (id: string) => {
    const [kind, name] = [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)];
    return kind === "secret"
      ? (await api(SecretsService).revealProjectSecret({ projectId, name })).value
      : (await api(SecretsService).revealProjectLogin({ projectId, app: name })).password;
  };
  const show = (id: string, name: string) =>
    ws.act(`open-${id}`, `Opened ${name}. This is in the audit log`, async () => {
      const value = await valueOf(id);
      setOpened({ id, value });
    });
  const copy = (id: string, name: string) =>
    ws.act(`open-${id}`, `Copied ${name}. This is in the audit log`, async () => {
      const value = await valueOf(id);
      await navigator.clipboard.writeText(value).catch(() => {
        throw new Error("The browser blocked the clipboard. Use Show instead");
      });
    });

  const close = () => {
    setSheet(undefined);
    setSecret(NO_SECRET);
    setLogin(NO_LOGIN);
    setEnvText("");
  };
  const saveSecret = async () => {
    const f = secret();
    const ok = await ws.act("vault-save", `Sealed ${f.name.trim()}`, () =>
      api(SecretsService).setProjectSecret({ projectId, name: f.name.trim(), requestBody: { value: f.value, url: given(f.url), notes: given(f.notes) } }),
    );
    if (!ok) return;
    close();
    await secrets.reload();
  };
  const saveLogin = async () => {
    const f = login();
    if (!APP_ID.test(f.app.trim())) return void ws.fail("Use a short name like my-app. A URL or a port can change, the name should not.");
    const ok = await ws.act("vault-save", `Sealed the login for ${f.app.trim()}`, () =>
      api(SecretsService).setProjectLogin({
        projectId,
        app: f.app.trim(),
        requestBody: { username: f.username.trim(), password: f.password, origin: given(f.origin), notes: given(f.notes) },
      }),
    );
    if (!ok) return;
    close();
    await logins.reload();
  };
  const importEnv = async () => {
    const pairs = parseEnv(envText());
    if (pairs.length === 0) return void ws.fail("There is no KEY=value line in that text.");
    const ok = await ws.act("vault-save", `Sealed ${plural(pairs.length, "secret")}`, async () => {
      for (const [name, value] of pairs) await api(SecretsService).setProjectSecret({ projectId, name, requestBody: { value } });
    });
    if (ok) close();
    await secrets.reload();
  };
  const removeSecret = async (name: string) => {
    await ws.act(`open-secret:${name}`, `Deleted ${name}`, () => api(SecretsService).deleteProjectSecret({ projectId, name }));
    await secrets.reload();
  };
  const removeLogin = async (app: string) => {
    await ws.act(`open-login:${app}`, `Deleted the login for ${app}`, () => api(SecretsService).deleteProjectLogin({ projectId, app }));
    await logins.reload();
  };

  const Value = (p: { id: string }) => (
    <Sealed name={p.id} value={opened()?.id === p.id ? opened()!.value : undefined} onSeal={() => setOpened(undefined)} />
  );
  const Actions = (p: { id: string; name: string; onDelete: () => void }) => (
    <td class="act">
      <div>
        <IconButton label={`Show ${p.name}`} busy={ws.busy(`open-${p.id}`)} onClick={() => void show(p.id, p.name)}><IconEye /></IconButton>
        <IconButton label={`Copy ${p.name}`} busy={ws.busy(`open-${p.id}`)} onClick={() => void copy(p.id, p.name)}><IconCopy /></IconButton>
        <Show when={ws.canWrite()}><DeleteButton label={`Delete ${p.name}`} onConfirm={p.onDelete} /></Show>
      </div>
    </td>
  );

  return (
    <>
      <PageIntro
        actions={
          <Show when={ws.canWrite()}>
            <Button onClick={() => setSheet("import")}>Import .env</Button>
            <Button onClick={() => setSheet("login")}>Add a login</Button>
            <Button tone="primary" onClick={() => setSheet("secret")}><IconPlus />Seal a secret</Button>
          </Show>
        }
      >
        Values are encrypted before they are stored. Opening one, by a person or by an agent, is written to the audit log. An opened value seals itself after 12 seconds.
      </PageIntro>

      <Plate title="Secrets" note={<>Use them in schedule payloads as <code>secret://NAME</code>.</>}>
        <Listing
          from={secrets}
          empty={<Empty title="Nothing sealed yet">Add one value, or paste a whole .env file.</Empty>}
        >
          {(items) => (
            <Table label="Secrets" columns={["Name", "Value", "For", "Changed", ""]}>
              <For each={items()}>
                {(item) => (
                  <tr>
                    <td class="mono name">{item.name}</td>
                    <td data-label="Value"><Value id={`secret:${item.name}`} /></td>
                    <td data-label="For"><Place url={item.url} notes={item.notes} /></td>
                    <td class="soft" data-label="Changed" title={formatDate(item.updated_at)}>{relative(item.updated_at)}</td>
                    <Actions id={`secret:${item.name}`} name={item.name} onDelete={() => void removeSecret(item.name)} />
                  </tr>
                )}
              </For>
            </Table>
          )}
        </Listing>
      </Plate>

      <Plate title="Logins" note="A username and password for one app. Agents look them up by the app's name, which stays the same when the address changes.">
        <Listing from={logins} empty={<Empty title="No logins yet">Store the test account of your app here, so agents can sign in without asking you for it.</Empty>}>
          {(items) => (
            <Table label="Logins" columns={["App", "Username", "Password", "Address", "Changed", ""]}>
              <For each={items()}>
                {(item) => (
                  <tr>
                    <td class="mono name">{item.app}</td>
                    <td data-label="Username">{item.username}</td>
                    <td data-label="Password"><Value id={`login:${item.app}`} /></td>
                    <td data-label="Address"><Place url={item.origin} notes={item.notes} /></td>
                    <td class="soft" data-label="Changed" title={formatDate(item.updated_at)}>{relative(item.updated_at)}</td>
                    <Actions id={`login:${item.app}`} name={`the login for ${item.app}`} onDelete={() => void removeLogin(item.app)} />
                  </tr>
                )}
              </For>
            </Table>
          )}
        </Listing>
      </Plate>

      <Show when={onDesktop()}><DeviceVault /></Show>

      <Sheet open={sheet() === "secret"} onClose={close} title="Seal a secret" note="A name that exists already gets the new value.">
        <SheetForm submit="Seal it" busy={ws.busy("vault-save")} onSubmit={() => void saveSecret()} onCancel={close}>
          <Input label="Name" class="code" placeholder="STRIPE_SECRET" required value={secret().name} onInput={(e) => setSecret((f) => ({ ...f, name: e.currentTarget.value }))} />
          <Input label="Value" type="password" autocomplete="off" required value={secret().value} onInput={(e) => setSecret((f) => ({ ...f, value: e.currentTarget.value }))} />
          <Input label="Where it is from (optional)" type="url" placeholder="https://dashboard.stripe.com" value={secret().url} onInput={(e) => setSecret((f) => ({ ...f, url: e.currentTarget.value }))} />
          <Input label="Note (optional)" value={secret().notes} onInput={(e) => setSecret((f) => ({ ...f, notes: e.currentTarget.value }))} />
        </SheetForm>
      </Sheet>
      <Sheet open={sheet() === "login"} onClose={close} title="Add a login">
        <SheetForm submit="Seal it" busy={ws.busy("vault-save")} onSubmit={() => void saveLogin()} onCancel={close}>
          <Input label="App" class="code" placeholder="my-app" hint="A short name that will not change." required value={login().app} onInput={(e) => setLogin((f) => ({ ...f, app: e.currentTarget.value }))} />
          <Input label="Username" autocomplete="off" required value={login().username} onInput={(e) => setLogin((f) => ({ ...f, username: e.currentTarget.value }))} />
          <Input label="Password" type="password" autocomplete="new-password" required value={login().password} onInput={(e) => setLogin((f) => ({ ...f, password: e.currentTarget.value }))} />
          <Input label="Current address (optional)" type="url" placeholder="http://localhost:3000" value={login().origin} onInput={(e) => setLogin((f) => ({ ...f, origin: e.currentTarget.value }))} />
          <Input label="Note (optional)" value={login().notes} onInput={(e) => setLogin((f) => ({ ...f, notes: e.currentTarget.value }))} />
        </SheetForm>
      </Sheet>
      <Sheet open={sheet() === "import"} onClose={close} title="Import a .env file" note="Names that exist already get the new value. Comments are skipped.">
        <SheetForm submit={`Seal ${plural(parseEnv(envText()).length, "secret")}`} busy={ws.busy("vault-save")} disabled={!envText().trim()} onSubmit={() => void importEnv()} onCancel={close}>
          <Textarea label="Contents" class="code" rows={10} placeholder={"DATABASE_URL=postgres://...\nSTRIPE_SECRET=..."} spellcheck={false} value={envText()} onInput={(e) => setEnvText(e.currentTarget.value)} />
        </SheetForm>
      </Sheet>
    </>
  );
}

function Place(props: { url?: string; notes?: string }) {
  const web = () => /^https?:\/\//i.test(props.url ?? "");
  return (
    <div>
      <Show when={web()} fallback={props.url}><a href={props.url} target="_blank" rel="noreferrer">{props.url!.replace(/^https?:\/\//, "")}</a></Show>
      <Show when={props.notes}><p class="soft">{props.notes}</p></Show>
    </div>
  );
}
