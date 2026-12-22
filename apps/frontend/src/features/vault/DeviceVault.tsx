import { For, Show, createSignal, onCleanup, onMount } from "solid-js";
import { errorMessage } from "../../lib/api";
import { useWorkspace } from "../../app/workspace";
import { Button, DeleteButton, IconButton, Input, Select } from "../../ui/controls";
import { IconCopy } from "../../ui/icons";
import { Plate, Table, Tag } from "../../ui/layout";

interface Status {
  exists: boolean;
  unlocked: boolean;
  expires_at: number | null;
}
interface Item {
  id: string;
  name: string;
  detail: string;
  login: boolean;
}

// The desktop app puts these commands on every page it shows. A browser has none.
const bridge = () =>
  (window as unknown as { __TAURI__?: { core: { invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T> } } }).__TAURI__;

export const onDesktop = () => bridge() !== undefined;

const invoke = <T,>(command: string, args?: Record<string, unknown>) => bridge()!.core.invoke<T>(command, args);

/** The vault kept on this computer, the same one the command line uses. Never sent to the server. */
export function DeviceVault() {
  const ws = useWorkspace();
  const [status, setStatus] = createSignal<Status>();
  const [items, setItems] = createSignal<Item[]>([]);
  const [error, setError] = createSignal("");
  const [form, setForm] = createSignal({ password: "", ttl: "900" });
  const [now, setNow] = createSignal(Date.now() / 1000);

  const refresh = async () => {
    const next = await invoke<Status>("vault_status");
    setStatus(next);
    if (!next.unlocked) return void setItems([]);
    const secrets = await invoke<{ name: string; url: string | null; notes: string | null }[]>("vault_secrets");
    const logins = await invoke<{ app: string; username: string; origin: string }[]>("vault_logins");
    setItems([
      ...secrets.map((s) => ({ id: s.name, name: s.name, detail: s.notes ?? s.url ?? "", login: false })),
      ...logins.map((l) => ({ id: l.app, name: l.app, detail: l.username, login: true })),
    ]);
  };
  const run = async (task: () => Promise<unknown>) => {
    setError("");
    try {
      await task();
      await refresh();
    } catch (cause) {
      setError(typeof cause === "string" ? cause : errorMessage(cause, "The vault on this computer did not answer"));
    }
  };
  onMount(() => {
    void run(async () => {});
    const timer = setInterval(() => setNow(Date.now() / 1000), 1000);
    onCleanup(() => clearInterval(timer));
  });

  const left = () => Math.max(0, Math.floor((status()?.expires_at ?? 0) - now()));
  const copy = (item: Item) =>
    run(async () => {
      const value = item.login
        ? (await invoke<{ password: string }>("vault_login_reveal", { app: item.id })).password
        : (await invoke<string>("vault_reveal", { name: item.id })).trimEnd();
      await navigator.clipboard.writeText(value);
      ws.say("done", `Copied ${item.name} from this computer`);
    });

  return (
    <Plate
      title="On this computer"
      note="The vault the command line uses. Nothing in it reaches the server."
      actions={
        <Show when={status()?.unlocked}>
          <Tag tone="lit">Open for {Math.floor(left() / 60)}:{String(left() % 60).padStart(2, "0")}</Tag>
          <Button small onClick={() => void run(() => invoke("vault_lock"))}>Lock</Button>
        </Show>
      }
    >
      <div class="plate-body grid gap-4">
        <Show when={error()}><p class="failed" role="alert">{error()}</p></Show>
        <Show when={status() && !status()!.exists}><p class="soft">There is no vault here yet. Make one with <code>grille vault init</code>.</p></Show>
        <Show when={status()?.exists && !status()!.unlocked}>
          <form
            class="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const { password, ttl } = form();
              setForm((f) => ({ ...f, password: "" }));
              void run(() => invoke("vault_unlock", { password, ttl: Number(ttl) }));
            }}
          >
            <Input label="Vault password" type="password" required value={form().password} onInput={(e) => setForm((f) => ({ ...f, password: e.currentTarget.value }))} />
            <Select
              label="Keep it open for"
              value={form().ttl}
              onPick={(ttl) => setForm((f) => ({ ...f, ttl }))}
              options={[{ value: "900", label: "15 minutes" }, { value: "3600", label: "1 hour" }, { value: "28800", label: "8 hours" }, { value: "86400", label: "24 hours" }]}
            />
            <Button tone="primary" type="submit">Open</Button>
          </form>
        </Show>
        <Show when={status()?.unlocked && items().length === 0}><p class="soft">It is empty.</p></Show>
      </div>
      <Show when={items().length > 0}>
        <Table label="On this computer" columns={["Name", "Kind", "Detail", ""]}>
          <For each={items()}>
            {(item) => (
              <tr>
                <td class="mono name">{item.name}</td>
                <td data-label="Kind">{item.login ? "Login" : "Secret"}</td>
                <td class="soft" data-label="Detail">{item.detail}</td>
                <td class="act">
                  <div>
                    <IconButton label={`Copy ${item.name}`} onClick={() => void copy(item)}><IconCopy /></IconButton>
                    <DeleteButton label={`Delete ${item.name}`} onConfirm={() => void run(() => (item.login ? invoke("vault_login_rm", { app: item.id }) : invoke("vault_rm", { name: item.id })))} />
                  </div>
                </td>
              </tr>
            )}
          </For>
        </Table>
      </Show>
    </Plate>
  );
}
