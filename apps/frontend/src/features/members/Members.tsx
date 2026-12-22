import {
  CreateInvitationRequest,
  EmailService,
  OrganizationsService,
  ProjectsService,
  type OrganizationMember,
  type ProjectMember,
  type UpdateOrganizationMemberRoleRequest,
  type UpdateProjectMemberRoleRequest,
} from "@grille/api-client";
import { For, Show, createMemo, createSignal } from "solid-js";
import { api, createFetch } from "../../app/fetch";
import { useWorkspace } from "../../app/workspace";
import { formatDate, relative } from "../../lib/format";
import { Button, Check, Choice, DeleteButton, Input, Select } from "../../ui/controls";
import { IconPlus } from "../../ui/icons";
import { Empty, Failed, Listing, Loading, PageIntro, Plate, Sheet, SheetForm, Table, Tag } from "../../ui/layout";

const ORG_ROLES = ["owner", "admin", "member"] as const;
const PROJECT_ROLES = ["admin", "developer", "viewer"] as const;

export function Members() {
  const ws = useWorkspace();
  const orgId = () => ws.org()?.id;
  const projectId = () => ws.project()?.id;

  const [tab, setTab] = createSignal<"org" | "project">("org");
  const [query, setQuery] = createSignal("");
  const [inviteOpen, setInviteOpen] = createSignal(false);
  const [invite, setInvite] = createSignal({
    email: "",
    orgRole: "member",
    attachProject: true,
    projectRole: "developer",
  });

  const orgMembers = createFetch(
    orgId,
    async (id) => (await api(OrganizationsService).listOrganizationMembers({ organizationId: id })).items,
    { keep: true },
  );
  const invitations = createFetch(
    orgId,
    async (id) => (await api(OrganizationsService).listOrganizationInvitations({ organizationId: id })).items,
    { keep: true },
  );
  const projectMembers = createFetch(
    projectId,
    async (id) => (await api(ProjectsService).listProjectMembers({ projectId: id })).items,
    { keep: true },
  );
  const emails = createFetch(
    projectId,
    async (id) => (await api(EmailService).listEmailLog({ projectId: id, limit: 25 })).items,
    { keep: true },
  );

  const pendingInvites = createMemo(() => (invitations.data() ?? []).filter((inv) => inv.status === "pending"));
  const filterList = <T extends { name: string; email: string }>(list: T[]) => {
    const needle = query().trim().toLowerCase();
    return needle ? list.filter((m) => m.name.toLowerCase().includes(needle) || m.email.toLowerCase().includes(needle)) : list;
  };

  const sendInvite = async () => {
    const id = orgId();
    if (!id) return;
    const f = invite();
    const ok = await ws.act("invite-send", `Invited ${f.email.trim()}`, () =>
      api(OrganizationsService).createInvitation({
        organizationId: id,
        requestBody: {
          email: f.email.trim(),
          orgRole: f.orgRole as CreateInvitationRequest.orgRole,
          projectId: f.attachProject && projectId() ? projectId() : null,
          projectRole: f.attachProject && projectId() ? (f.projectRole as CreateInvitationRequest.projectRole) : null,
        },
      }),
    );
    if (!ok) return;
    setInviteOpen(false);
    setInvite({ email: "", orgRole: "member", attachProject: true, projectRole: "developer" });
    await Promise.all([invitations.reload(), emails.reload()]);
  };

  const revokeInvite = async (invitationId: string, email: string) => {
    const id = orgId();
    if (!id) return;
    const ok = await ws.act(`inv-del-${invitationId}`, `Revoked invitation for ${email}`, () =>
      api(OrganizationsService).revokeInvitation({ organizationId: id, invitationId }),
    );
    if (ok) await invitations.reload();
  };

  const setRole = async (member: OrganizationMember | ProjectMember, role: string, kind: "org" | "project") => {
    if (kind === "org" && orgId()) {
      const ok = await ws.act(`role-${member.user_id}`, `Updated ${member.email} to ${role}`, () =>
        api(OrganizationsService).updateOrganizationMemberRole({
          organizationId: orgId()!,
          userId: member.user_id,
          requestBody: { role: role as UpdateOrganizationMemberRoleRequest.role },
        }),
      );
      if (ok) await orgMembers.reload();
    } else if (kind === "project" && projectId()) {
      const ok = await ws.act(`role-${member.user_id}`, `Updated ${member.email} to ${role}`, () =>
        api(ProjectsService).updateProjectMemberRole({
          projectId: projectId()!,
          userId: member.user_id,
          requestBody: { role: role as UpdateProjectMemberRoleRequest.role },
        }),
      );
      if (ok) await projectMembers.reload();
    }
  };

  const removeMember = async (member: OrganizationMember | ProjectMember, kind: "org" | "project") => {
    if (kind === "org" && orgId()) {
      const ok = await ws.act(`rm-${member.user_id}`, `Removed ${member.email}`, () =>
        api(OrganizationsService).removeOrganizationMember({ organizationId: orgId()!, userId: member.user_id }),
      );
      if (ok) await orgMembers.reload();
    } else if (kind === "project" && projectId()) {
      const ok = await ws.act(`rm-${member.user_id}`, `Removed ${member.email}`, () =>
        api(ProjectsService).removeProjectMember({ projectId: projectId()!, userId: member.user_id }),
      );
      if (ok) await projectMembers.reload();
    }
  };

  const canManage = () => (tab() === "org" ? ws.canOrg() : ws.canAdmin());

  return (
    <>
      <PageIntro
        actions={
          <Show when={ws.canOrg()}>
            <Button tone="primary" onClick={() => setInviteOpen(true)}><IconPlus />Invite member</Button>
          </Show>
        }
      >
        Manage workspace and project membership, pending invitations, and transactional email delivery logs.
      </PageIntro>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <Choice
          tabs
          label="Member scopes"
          value={tab()}
          options={[
            { value: "org", label: "Organization", count: orgMembers.data()?.length },
            { value: "project", label: "Project", count: projectMembers.data()?.length },
          ]}
          onPick={setTab}
        />
        <div style="width:min(100%, 16rem)">
          <Input label="Filter members" hideLabel placeholder="Filter by name or email" value={query()} onInput={(e) => setQuery(e.currentTarget.value)} />
        </div>
      </div>

      <Plate title={tab() === "org" ? "Organization members" : "Project members"}>
        <Show when={tab() === "org"}>
          <Listing from={orgMembers} empty={<Empty title="No members yet">Invite teammates to collaborate in this organization.</Empty>}>
            {(items) => (
              <MemberTable
                rows={filterList(items())}
                roles={ORG_ROLES}
                kind="org"
                canManage={canManage()}
                currentUserId={ws.user()?.id}
                onRole={(m, r) => void setRole(m, r, "org")}
                onRemove={(m) => void removeMember(m, "org")}
              />
            )}
          </Listing>
        </Show>
        <Show when={tab() === "project"}>
          <Listing from={projectMembers} empty={<Empty title="No project members">Grant a member scoped access to this project.</Empty>}>
            {(items) => (
              <MemberTable
                rows={filterList(items())}
                roles={PROJECT_ROLES}
                kind="project"
                canManage={canManage()}
                currentUserId={ws.user()?.id}
                onRole={(m, r) => void setRole(m, r, "project")}
                onRemove={(m) => void removeMember(m, "project")}
              />
            )}
          </Listing>
        </Show>
      </Plate>

      <Show when={pendingInvites().length > 0}>
        <Plate title="Pending invitations">
          <Table label="Pending invitations" columns={["Email", "Org role", "Project role", "Expires", ""]}>
            <For each={pendingInvites()}>
              {(inv) => (
                <tr>
                  <td class="name">{inv.email}</td>
                  <td data-label="Org role"><Tag>{inv.org_role}</Tag></td>
                  <td data-label="Project role">
                    <Show when={inv.project_role} fallback={<span class="soft">-</span>}>
                      <Tag>{inv.project_role}{inv.project_name ? ` - ${inv.project_name}` : ""}</Tag>
                    </Show>
                  </td>
                  <td class="soft" data-label="Expires" title={formatDate(inv.expires_at)}>{relative(inv.expires_at)}</td>
                  <td class="act">
                    <Show when={ws.canOrg()}>
                      <DeleteButton label={`Revoke invitation for ${inv.email}`} onConfirm={() => void revokeInvite(inv.id, inv.email)} />
                    </Show>
                  </td>
                </tr>
              )}
            </For>
          </Table>
        </Plate>
      </Show>

      <Plate title="Email log" note="Every outbound transactional email recorded, including delivery failures.">
        <Show when={!emails.error()} fallback={<div class="plate-body"><Failed text={emails.error()} retry={emails.reload} /></div>}>
          <Show when={emails.data()} fallback={<Loading rows={3} />}>
            {(items) => (
              <Show when={items().length > 0} fallback={<Empty title="No emails sent yet">Invitations and verification emails appear here.</Empty>}>
                <Table label="Email log" columns={["To", "Subject", "Template", "Status", "Sent"]}>
                  <For each={items()}>
                    {(mail) => (
                      <tr>
                        <td class="name">{mail.to_email}</td>
                        <td class="soft" data-label="Subject" title={mail.error || mail.subject}>{mail.subject}</td>
                        <td data-label="Template"><Tag>{mail.template}</Tag></td>
                        <td data-label="Status"><Tag tone={mail.status === "sent" ? "ok" : "bad"}>{mail.status}</Tag></td>
                        <td class="soft" data-label="Sent" title={formatDate(mail.created_at)}>{relative(mail.created_at)}</td>
                      </tr>
                    )}
                  </For>
                </Table>
              </Show>
            )}
          </Show>
        </Show>
      </Plate>

      <Sheet open={inviteOpen()} onClose={() => setInviteOpen(false)} title="Invite member">
        <SheetForm submit="Send invitation" busy={ws.busy("invite-send")} disabled={!invite().email.trim()} onSubmit={() => void sendInvite()} onCancel={() => setInviteOpen(false)}>
          <Input label="Email" type="email" placeholder="teammate@example.com" required value={invite().email} onInput={(e) => setInvite((f) => ({ ...f, email: e.currentTarget.value }))} />
          <Select label="Organization role" value={invite().orgRole} options={ORG_ROLES} onPick={(orgRole) => setInvite((f) => ({ ...f, orgRole }))} />
          <Show when={projectId()}>
            <Check label="Also grant access to the active project" checked={invite().attachProject} onChange={(attachProject) => setInvite((f) => ({ ...f, attachProject }))} />
            <Show when={invite().attachProject}>
              <Select label="Project role" value={invite().projectRole} options={PROJECT_ROLES} onPick={(projectRole) => setInvite((f) => ({ ...f, projectRole }))} />
            </Show>
          </Show>
        </SheetForm>
      </Sheet>
    </>
  );
}

function MemberTable(props: {
  rows: (OrganizationMember | ProjectMember)[];
  roles: readonly string[];
  kind: "org" | "project";
  canManage: boolean;
  currentUserId?: string;
  onRole: (member: OrganizationMember | ProjectMember, role: string) => void;
  onRemove: (member: OrganizationMember | ProjectMember) => void;
}) {
  return (
    <Show when={props.rows.length > 0} fallback={<Empty title="No matching members">Clear the filter to see everyone.</Empty>}>
      <Table label={`${props.kind} members`} columns={["Member", "Status", "Role", "Joined", ""]}>
        <For each={props.rows}>
          {(member) => {
            const self = () => member.user_id === props.currentUserId;
            return (
              <tr>
                <td class="name">
                  <span>{member.name || "Unnamed"}</span>
                  <Show when={self()}> <Tag tone="lit">you</Tag></Show>
                  <p class="soft font-normal">{member.email}</p>
                </td>
                <td data-label="Status">
                  <Tag tone={member.email_verified ? "ok" : "warn"}>{member.email_verified ? "verified" : "unverified"}</Tag>
                </td>
                <td data-label="Role">
                  <Show when={props.canManage && !self()} fallback={<Tag>{member.role}</Tag>}>
                    <Select
                      label={`Role for ${member.email}`}
                      hideLabel
                      value={member.role}
                      options={props.roles}
                      onPick={(role) => props.onRole(member, role)}
                    />
                  </Show>
                </td>
                <td class="soft" data-label="Joined" title={formatDate(member.joined_at)}>{relative(member.joined_at)}</td>
                <td class="act">
                  <Show when={props.canManage && !self()}>
                    <DeleteButton label={`Remove ${member.email}`} onConfirm={() => props.onRemove(member)} />
                  </Show>
                </td>
              </tr>
            );
          }}
        </For>
      </Table>
    </Show>
  );
}
