import { For, Show, createMemo, createSignal } from "solid-js";
import { createFetch, demo } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { authClient } from "../../lib/auth-client";
import { demoService } from "../../lib/demo-mode";
import { formatDate, relative } from "../../lib/format";
import { Button, DeleteButton, Input, Select } from "../../ui/controls";
import { IconRefresh } from "../../ui/icons";
import { Empty, Failed, Loading, PageIntro, Plate, Table, Tag } from "../../ui/layout";

interface AuthUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role?: string | null;
  banned?: boolean | null;
  createdAt: string | Date;
}

const ROLES = ["admin", "user"] as const;

export function SignIns() {
  const ws = useWorkspace();
  const [query, setQuery] = createSignal("");

  const users = createFetch(
    () => (ws.isInstanceAdmin() ? "admin" : undefined),
    async () => {
      if (demo) return (await demoService.listAuthUsers()) as AuthUser[];
      const res = await authClient.admin.listUsers({ query: { limit: 100 } });
      if (res.error) throw new Error(res.error.message ?? "Could not load accounts");
      return res.data.users as AuthUser[];
    },
    { keep: true },
  );

  const filtered = createMemo(() => {
    const needle = query().trim().toLowerCase();
    const list = users.data() ?? [];
    return needle ? list.filter((u) => u.name.toLowerCase().includes(needle) || u.email.toLowerCase().includes(needle)) : list;
  });

  const setRole = async (user: AuthUser, role: string) => {
    const ok = await ws.act(`auth-role-${user.id}`, `Changed role of ${user.email} to ${role}`, async () => {
      if (demo) return demoService.setAuthUserRole(user.id, role);
      const res = await authClient.admin.setRole({ userId: user.id, role: role as "admin" | "user" });
      if (res.error) throw new Error(res.error.message ?? "Role update failed");
    });
    if (ok) await users.reload();
  };

  const setBanned = async (user: AuthUser, banned: boolean) => {
    const ok = await ws.act(`auth-ban-${user.id}`, `${banned ? "Banned" : "Unbanned"} ${user.email}`, async () => {
      if (demo) return demoService.setAuthUserBanned(user.id, banned);
      const res = banned ? await authClient.admin.banUser({ userId: user.id }) : await authClient.admin.unbanUser({ userId: user.id });
      if (res.error) throw new Error(res.error.message ?? "Ban update failed");
    });
    if (ok) await users.reload();
  };

  const removeUser = async (user: AuthUser) => {
    const ok = await ws.act(`auth-rm-${user.id}`, `Deleted ${user.email}`, async () => {
      if (demo) return demoService.removeAuthUser(user.id);
      const res = await authClient.admin.removeUser({ userId: user.id });
      if (res.error) throw new Error(res.error.message ?? "Delete failed");
    });
    if (ok) await users.reload();
  };

  return (
    <>
      <PageIntro actions={<Show when={ws.isInstanceAdmin()}><Button onClick={() => void users.reload()}><IconRefresh />Refresh</Button></Show>}>
        Every account that can sign in to this Grille instance. Instance admins can change roles, ban, or remove accounts.
      </PageIntro>

      <Show
        when={ws.isInstanceAdmin()}
        fallback={
          <Plate>
            <Empty title="Instance admin access required">Ask an instance administrator or add your email to <code>AUTH_ADMIN_EMAILS</code>.</Empty>
          </Plate>
        }
      >
        <Plate title={`Accounts (${users.data()?.length ?? 0})`}>
          <div class="toolbar">
            <Input label="Filter accounts" hideLabel placeholder="Filter by name or email" value={query()} onInput={(e) => setQuery(e.currentTarget.value)} />
          </div>
          <Show when={!users.error()} fallback={<div class="plate-body"><Failed text={users.error()} retry={users.reload} /></div>}>
            <Show when={users.data()} fallback={<Loading rows={4} />}>
              <Show when={filtered().length > 0} fallback={<Empty title="No matching accounts">Try another filter.</Empty>}>
                <Table label="Instance accounts" columns={["Account", "Status", "Role", "Joined", ""]}>
                  <For each={filtered()}>
                    {(u) => {
                      const self = () => u.id === ws.user()?.id;
                      const joined = () => (u.createdAt instanceof Date ? u.createdAt.toISOString() : String(u.createdAt));
                      return (
                        <tr>
                          <td class="name">
                            <span>{u.name || "Unnamed"}</span>
                            <Show when={self()}> <Tag tone="lit">you</Tag></Show>
                            <p class="soft font-normal">{u.email}</p>
                          </td>
                          <td data-label="Status">
                            <span class="flex items-center gap-1 flex-wrap">
                              <Tag tone={u.emailVerified ? "ok" : "warn"}>{u.emailVerified ? "verified" : "unverified"}</Tag>
                              <Show when={u.banned}><Tag tone="bad">banned</Tag></Show>
                            </span>
                          </td>
                          <td data-label="Role">
                            <Show when={!self()} fallback={<Tag>{u.role ?? "user"}</Tag>}>
                              <Select
                                label={`Role for ${u.email}`}
                                hideLabel
                                value={u.role ?? "user"}
                                options={ROLES}
                                onPick={(role) => void setRole(u, role)}
                              />
                            </Show>
                          </td>
                          <td class="soft" data-label="Joined" title={formatDate(u.createdAt)}>{relative(joined())}</td>
                          <td class="act">
                            <Show when={!self()}>
                              <div>
                                <Button small tone="quiet" busy={ws.busy(`auth-ban-${u.id}`)} onClick={() => void setBanned(u, !u.banned)}>
                                  {u.banned ? "Unban" : "Ban"}
                                </Button>
                                <DeleteButton label={`Delete ${u.email}`} onConfirm={() => void removeUser(u)} />
                              </div>
                            </Show>
                          </td>
                        </tr>
                      );
                    }}
                  </For>
                </Table>
              </Show>
            </Show>
          </Show>
        </Plate>
      </Show>
    </>
  );
}
