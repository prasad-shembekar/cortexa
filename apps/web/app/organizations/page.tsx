"use client";

import { OrganizationAudit } from "@/components/organizations/organization-audit";

import { AuthGuard } from "@/components/auth/auth-guard";
import { PersonalArchive } from "@/components/auth/personal-archive";
import { OrganizationBilling } from "@/components/content/organization-billing";
import { OrganizationApiKeys } from "@/components/content/organization-api-keys";
import { OrganizationWebhooks } from "@/components/content/organization-webhooks";
import { OrganizationIntegrations } from "@/components/content/organization-integrations";
import { AppShell } from "@/components/layout/app-shell";

import { Building2, Check, Copy, LoaderCircle, Plus, Users, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { activeWorkspaceId, clearActiveWorkspace, switchWorkspace } from "@/lib/api/workspace";

import {
  createOrganization,
  createWorkspace,
  getOrganizationMembers,
  getOrganizations,
  inviteOrganizationMember,
  getOrganizationInvitations,
  revokeOrganizationInvitation,
  updateOrganizationMemberRole,
  removeOrganizationMember,
  transferOrganizationOwnership,
  requestOrganizationDeletion,
  saveOrganizationSettings,
  type OrganizationInvitation,
  type Organization,
  type OrganizationMember,
} from "@/lib/api/organizations";

const mailStatusLabel = {
  MANUAL: "Manual delivery",
  QUEUED: "Email queued",
  SENDING: "Sending email",
  SENT: "Accepted by mail provider",
  FAILED: "Email failed. Revoke and reinvite to retry.",
};

export default function OrganizationsPage() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]);
  const [loadedOrganizationId, setLoadedOrganizationId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"ADMIN" | "MEMBER">("MEMBER");
  const [invitationToken, setInvitationToken] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [transfer, setTransfer] = useState<{ organizationId: string; member: OrganizationMember } | null>(null);
  const [transferPassword, setTransferPassword] = useState("");

  const selected = organizations.find((item) => item.id === selectedId);

  async function handleSettings(event: React.FormEvent<HTMLFormElement>, workspaceId?: string) {
    event.preventDefault();
    if (!selected || isSaving) return;
    const fields = new FormData(event.currentTarget);
    const name = fields.get("name");
    if (typeof name !== "string" || name.trim().length < 2) {
      setError("Enter a name with at least two characters.");
      return;
    }
    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      await saveOrganizationSettings(selected.id, {
        name: name.trim(),
        description: String(fields.get("description") ?? ""),
        ...(workspaceId ? { makeDefault: fields.has("makeDefault") } : {}),
      }, workspaceId);
      setNotice(workspaceId ? "Workspace settings saved." : "Organization settings saved.");
      await loadOrganizations();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save settings.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleOrganizationDeletion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || isSaving) return;
    const values = new FormData(event.currentTarget);
    const confirmedName = values.get("name");
    const password = values.get("currentPassword");
    if (confirmedName !== selected.name || typeof password !== "string") {
      setError("Enter the exact organization name and your current password.");
      return;
    }
    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      await requestOrganizationDeletion(selected.id, confirmedName, password);
      if (selected.workspaces.some(({ id }) => id === activeWorkspaceId())) {
        clearActiveWorkspace();
      }
      setOrganizations((items) => items.filter(({ id }) => id !== selected.id));
      setSelectedId("");
      setNotice("Organization deletion requested. Its workspaces are now unavailable.");
      await loadOrganizations();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not request organization deletion.");
    } finally {
      setIsSaving(false);
    }
  }

  const loadOrganizations = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await getOrganizations();
      const items = response.data ?? [];
      setOrganizations(items);
      const billingId = new URLSearchParams(window.location.search).get("billing");
      setSelectedId((current) =>
        items.some((item) => item.id === current) ? current
          : (items.find((item) => item.id === billingId)?.id ?? items[0]?.id ?? ""),
      );
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load organizations.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadMembers = useCallback(async (organizationId: string, signal?: AbortSignal) => {
    try {
      const role = organizations.find(({ id }) => id === organizationId)?.members[0]?.role;
      const [memberResponse, invitationResponse] = await Promise.all([
        getOrganizationMembers(organizationId),
        role === "OWNER" || role === "ADMIN"
          ? getOrganizationInvitations(organizationId)
          : Promise.resolve({ data: [] }),
      ]);
      if (signal?.aborted) return;
      setLoadedOrganizationId(organizationId);
      setMembers(memberResponse.data ?? []);
      setInvitations(invitationResponse.data ?? []);
    } catch (loadError) {
      if (signal?.aborted) return;
      setMembers([]);
      setInvitations([]);
      setError(loadError instanceof Error ? loadError.message : "Unable to load members.");
    }
  }, [organizations]);

  useEffect(() => {
    void loadOrganizations();
  }, [loadOrganizations]);

  useEffect(() => {
    const controller = new AbortController();
    if (selectedId) void loadMembers(selectedId, controller.signal);
    return () => controller.abort();
  }, [selectedId, loadMembers]);

  async function handleCreateOrganization(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationName.trim()) return;
    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      await createOrganization(organizationName.trim());
      setOrganizationName("");
      setNotice("Organization created.");
      await loadOrganizations();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to create organization.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCreateWorkspace(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId || !workspaceName.trim()) return;
    setIsSaving(true);
    setError("");
    try {
      await createWorkspace(selectedId, workspaceName.trim());
      setWorkspaceName("");
      setNotice("Workspace created.");
      await loadOrganizations();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to create workspace.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId || !inviteEmail.trim()) return;
    setIsSaving(true);
    setError("");
    setInvitationToken("");
    try {
      const response = await inviteOrganizationMember(selectedId, inviteEmail.trim(), inviteRole);
      setInvitationToken(response.data.invitationToken);
      setInviteEmail("");
      setNotice(response.data.mailStatus === "QUEUED"
        ? "Invitation queued for email delivery."
        : "Invitation created. Copy the link and share it securely with the invitee.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to create invitation.");
    } finally {
      setIsSaving(false);
    }
  }


  async function handleRoleChange(memberId: string, role: "ADMIN" | "MEMBER") {
    if (!selectedId) return;
    try {
      await updateOrganizationMemberRole(selectedId, memberId, role);
      await loadMembers(selectedId);
      setNotice("Member role updated.");
    } catch (roleError) {
      setError(roleError instanceof Error ? roleError.message : "Unable to update member role.");
    }
  }

  async function handleRemoveMember(memberId: string) {
    if (!selectedId || !window.confirm("Remove this member from the organization?")) return;
    try {
      await removeOrganizationMember(selectedId, memberId);
      await loadMembers(selectedId);
      setNotice("Member removed.");
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Unable to remove member.");
    }
  }

  async function handleTransfer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!transfer || transfer.organizationId !== selectedId || isSaving) return;
    setIsSaving(true);
    setError("");
    try {
      await transferOrganizationOwnership(selectedId, transfer.member.id, transferPassword);
      setTransfer(null);
      await loadOrganizations();
      setNotice("Ownership transferred. You are now an administrator.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not transfer ownership.");
    } finally {
      setTransferPassword("");
      setIsSaving(false);
    }
  }

  async function handleRevokeInvitation(invitationId: string) {
    if (!selectedId) return;
    try {
      await revokeOrganizationInvitation(selectedId, invitationId);
      await loadMembers(selectedId);
      setNotice("Invitation revoked.");
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : "Unable to revoke invitation.");
    }
  }

  async function copyInvitationToken() {
    try {
      const invitationUrl = `${window.location.origin}/invitations/accept#token=${encodeURIComponent(invitationToken)}`;
      await navigator.clipboard.writeText(invitationUrl);
      setNotice("Invitation link copied.");
    } catch {
      setError("Unable to copy the invitation link. Check clipboard permissions.");
    }
  }

  return (
    <AuthGuard>
      <AppShell>
        <main className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8">
      <header className="mb-8">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <Building2 size={20} aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">Organizations & workspaces</h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">
          Create an organization, organize workspaces and manage membership. Existing personal information remains private until it is explicitly moved into a shared workspace.
        </p>
      </header>

      {error && (
        <div role="alert" className="mb-5 flex items-start justify-between rounded-lg border border-red-300/50 bg-red-50/50 px-4 py-3 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" aria-label="Dismiss error" onClick={() => setError("")}><X size={16} /></button>
        </div>
      )}
      {notice && (
        <div role="status" className="mb-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--text-secondary)]">{notice}</div>
      )}

      <section className="mb-8 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Create an organization</h2>
        <form onSubmit={handleCreateOrganization} className="flex flex-col gap-3 sm:flex-row">
          <label className="sr-only" htmlFor="organization-name">Organization name</label>
          <input id="organization-name" value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} minLength={2} maxLength={80} required placeholder="e.g. Acme Research" className="h-10 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-sm outline-none focus:border-[var(--accent)]" />
          <button disabled={isSaving} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--foreground)] px-4 text-sm font-medium text-[var(--background)] disabled:opacity-50">
            {isSaving ? <LoaderCircle size={15} className="animate-spin" /> : <Plus size={15} />} Create organization
          </button>
        </form>
      </section>

      {isLoading ? (
        <div className="flex items-center gap-2 py-12 text-sm text-[var(--text-muted)]"><LoaderCircle size={17} className="animate-spin" /> Loading organizations…</div>
      ) : organizations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-strong)] px-6 py-12 text-center">
          <Building2 size={24} className="mx-auto mb-3 text-[var(--text-muted)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">No organizations yet</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">Create your first organization to start setting up a team workspace.</p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Your organizations</h2>
            <div className="space-y-2">
              {organizations.map((organization) => (
                <button key={organization.id} type="button" onClick={() => setSelectedId(organization.id)} aria-pressed={selectedId === organization.id} className={["w-full rounded-lg border px-3 py-3 text-left transition-colors", selectedId === organization.id ? "border-[var(--accent)] bg-[var(--surface-subtle)]" : "border-[var(--border)] hover:bg-[var(--surface-subtle)]"].join(" ")}>
                  <span className="block truncate text-sm font-medium text-[var(--text-primary)]">{organization.name}</span>
                  <span className="mt-1 block text-xs text-[var(--text-muted)]">{organization.members[0]?.role ?? "MEMBER"} · {organization.workspaces.length} workspaces</span>
                </button>
              ))}
            </div>
          </section>

          {selected && (
            <div className="space-y-6">
              {["OWNER", "ADMIN"].includes(selected.members[0]?.role ?? "") && (
                <OrganizationBilling
                  key={selected.id}
                  organizationId={selected.id}
                  opened={new URLSearchParams(window.location.search).get("billing") === selected.id}
                />
              )}
              {["OWNER", "ADMIN"].includes(selected.members[0]?.role ?? "") && (
                <OrganizationApiKeys key={selected.id + "-api-keys"} organizationId={selected.id} workspaces={selected.workspaces} />
              )}
              {["OWNER", "ADMIN"].includes(selected.members[0]?.role ?? "") && (
                <OrganizationWebhooks key={selected.id + "-webhooks"} organizationId={selected.id} workspaces={selected.workspaces} />
              )}
              {["OWNER", "ADMIN"].includes(selected.members[0]?.role ?? "") && (
                <OrganizationIntegrations key={selected.id + "-integrations"} organizationId={selected.id} workspaces={selected.workspaces} />
              )}
              <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
                <h2 className="mb-1 text-sm font-semibold text-[var(--text-primary)]">Workspaces</h2>
                {selected.description && <p className="mb-4 break-words text-sm text-[var(--text-muted)]">{selected.description}</p>}
                <div className="mb-3">
                  {selected.workspaces.filter((workspace) => workspace.isDefault).map((workspace) => (
                    <button key={workspace.id} type="button" className="rounded-md border border-[var(--border)] px-3 py-2 text-sm"
                      onClick={() => switchWorkspace(workspace.id)}>
                      Open default workspace
                    </button>
                  ))}
                </div>
                <div className="mb-4 space-y-2">
                  {selected.workspaces.map((workspace) => (
                    <div key={workspace.id} className="flex items-center justify-between rounded-lg border border-[var(--border)] px-3 py-2.5">
                      <div className="min-w-0">
                        <span className="text-sm text-[var(--text-primary)]">{workspace.name}</span>
                        {workspace.description && <p className="break-words text-xs text-[var(--text-muted)]">{workspace.description}</p>}
                      </div>
                      {workspace.isDefault && <span className="text-xs text-[var(--text-muted)]">Default</span>}
                    </div>
                  ))}
                </div>
                {["OWNER", "ADMIN"].includes(selected.members[0]?.role ?? "") && (
                  <details key={selected.id + "-archive"} className="mt-5 border-t border-[var(--border)] pt-4">
                    <summary className="cursor-pointer text-sm font-medium">Organization data archive</summary>
                    <p className="mt-3 text-sm text-[var(--text-secondary)]">Export shared workspace data and scan-approved attachment files.</p>
                    <PersonalArchive organizationId={selected.id} disabled={isSaving} />
                  </details>
                )}
                {["OWNER", "ADMIN"].includes(selected.members[0]?.role ?? "") && (
                  <details key={selected.id + "-settings"} className="mt-5 border-t border-[var(--border)] pt-4">
                    <summary className="cursor-pointer text-sm font-medium">Organization and workspace settings</summary>
                    <div className="mt-4 space-y-4">
                      <form key={JSON.stringify([selected.name, selected.description])} className="grid gap-2" onSubmit={(event) => void handleSettings(event)}>
                        <label className="flex-1 text-sm">Organization name
                          <input name="name" defaultValue={selected.name} required minLength={2} maxLength={80}
                            className="mt-1 block w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2" />
                        </label>
                        <label className="text-sm">Organization description
                          <textarea name="description" defaultValue={selected.description} maxLength={500} rows={2}
                            className="mt-1 block w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2" />
                        </label>
                        <button type="submit" disabled={isSaving} className="w-fit rounded-md border border-[var(--border)] px-3 py-2 text-sm disabled:opacity-50">Save organization settings</button>
                      </form>
                      {selected.workspaces.map((workspace) => (
                        <form key={JSON.stringify([workspace.id, workspace.name, workspace.description, workspace.isDefault])} className="grid gap-2"
                          onSubmit={(event) => void handleSettings(event, workspace.id)}>
                          <label className="flex-1 text-sm">Name for {workspace.name}
                            <input name="name" defaultValue={workspace.name} required minLength={2} maxLength={60}
                              className="mt-1 block w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2" />
                          </label>
                          <label className="text-sm">Description for {workspace.name}
                            <textarea name="description" defaultValue={workspace.description} maxLength={500} rows={2}
                              className="mt-1 block w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2" />
                          </label>
                          {!workspace.isDefault && <label className="flex items-center gap-2 text-sm">
                            <input type="checkbox" name="makeDefault" />
                            Make {workspace.name} the default workspace
                          </label>}
                          <button type="submit" disabled={isSaving} className="w-fit rounded-md border border-[var(--border)] px-3 py-2 text-sm disabled:opacity-50">Save workspace settings</button>
                        </form>
                      ))}
                    </div>
                  </details>
                )}
                {selected.members[0]?.role !== "MEMBER" && (
                  <form onSubmit={handleCreateWorkspace} className="flex flex-col gap-2 sm:flex-row">
                    <label className="sr-only" htmlFor="workspace-name">Workspace name</label>
                    <input id="workspace-name" value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} minLength={2} maxLength={60} required placeholder="New workspace name" className="h-10 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-sm outline-none focus:border-[var(--accent)]" />
                    <button disabled={isSaving} className="h-10 rounded-lg border border-[var(--border)] px-4 text-sm font-medium text-[var(--text-primary)] disabled:opacity-50">Add workspace</button>
                  </form>
                )}
                {selected.members[0]?.role === "OWNER" && (
                  <details key={selected.id} className="mt-5 border-t border-[var(--border)] pt-4">
                    <summary className="cursor-pointer text-sm font-medium text-[var(--danger)]">Delete organization</summary>
                    <form className="mt-4 grid gap-3" onSubmit={(event) => void handleOrganizationDeletion(event)}>
                      <p className="text-sm text-[var(--text-secondary)]">
                        Members will immediately lose access. The organization and all of its workspaces will be permanently deleted.
                      </p>
                      <label className="text-sm">Type {selected.name} to confirm
                        <input name="name" required maxLength={80} autoComplete="off"
                          className="mt-1 block w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2" />
                      </label>
                      <label className="text-sm">Password to confirm organization deletion
                        <input name="currentPassword" type="password" required maxLength={100} autoComplete="current-password"
                          className="mt-1 block w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2" />
                      </label>
                      <button type="submit" disabled={isSaving} className="w-fit rounded-md border border-[var(--danger)] px-3 py-2 text-sm font-medium text-[var(--danger)] disabled:opacity-50">
                        Permanently delete organization
                      </button>
                    </form>
                  </details>
                )}
              </section>

              <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
                <div className="mb-4 flex items-center gap-2">
                  <Users size={17} className="text-[var(--text-muted)]" />
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">Members</h2>
                </div>
                <div className="mb-5 divide-y divide-[var(--border)]">
                  {(loadedOrganizationId === selected.id ? members : []).map((member) => (
                    <div key={member.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">{member.user.displayName}</p>
                        <p className="truncate text-xs text-[var(--text-muted)]">{member.user.email}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {selected.members[0]?.role === "OWNER" && member.role !== "OWNER" && (
                          <select aria-label={`Role for ${member.user.email}`} value={member.role} onChange={(event) => void handleRoleChange(member.id, event.target.value as "ADMIN" | "MEMBER")} className="h-8 rounded-md border border-[var(--border)] bg-[var(--background)] px-2 text-[10px]">
                            <option value="MEMBER">Member</option>
                            <option value="ADMIN">Admin</option>
                          </select>
                        )}
                        <span className="text-xs text-[var(--text-muted)]">{member.role}</span>
                        {((selected.members[0]?.role === "OWNER" && member.role !== "OWNER") ||
                          (selected.members[0]?.role === "ADMIN" && member.role === "MEMBER")) && (
                          <button type="button" onClick={() => void handleRemoveMember(member.id)} className="rounded-md px-2 py-1 text-[10px] text-[var(--danger)] hover:bg-[var(--surface-subtle)]">Remove</button>
                        )}
                        {selected.members[0]?.role === "OWNER" && member.role !== "OWNER" && (
                          <button type="button" disabled={isSaving} onClick={() => {
                            setTransfer({ organizationId: selected.id, member });
                            setTransferPassword("");
                          }} className="rounded-md px-2 py-1 text-xs underline">Transfer ownership</button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {transfer?.organizationId === selected.id && selected.members[0]?.role === "OWNER" && (
                  <form onSubmit={(event) => void handleTransfer(event)} className="mb-5 space-y-3 rounded-md border border-[var(--border-strong)] p-4">
                    <h3 className="text-sm font-medium">Transfer ownership to {transfer.member.user.displayName}</h3>
                    <p className="text-sm text-[var(--text-secondary)]">The new owner will manage ownership and roles. Your role will become administrator.</p>
                    <label className="block text-sm">Current password
                      <input type="password" autoComplete="current-password" required maxLength={100}
                        value={transferPassword} onChange={(event) => setTransferPassword(event.target.value)}
                        className="mt-1 block w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2" />
                    </label>
                    <div className="flex flex-wrap gap-3">
                      <button className="rounded-md bg-[var(--foreground)] px-3 py-2 text-sm text-[var(--background)]" type="submit" disabled={isSaving}>Confirm ownership transfer</button>
                      <button type="button" disabled={isSaving} className="text-sm underline" onClick={() => {
                        setTransfer(null);
                        setTransferPassword("");
                      }}>Cancel</button>
                    </div>
                  </form>
                )}
                {selected.members[0]?.role !== "MEMBER" && (
                  <form onSubmit={handleInvite} className="space-y-3 border-t border-[var(--border)] pt-4">
                    <h3 className="text-xs font-semibold text-[var(--text-primary)]">Invite a teammate</h3>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <label className="sr-only" htmlFor="invite-email">Email address</label>
                      <input id="invite-email" type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} required placeholder="teammate@example.com" className="h-10 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-sm outline-none focus:border-[var(--accent)]" />
                      <label className="sr-only" htmlFor="invite-role">Organization role</label>
                      <select id="invite-role" value={inviteRole} onChange={(event) => setInviteRole(event.target.value as "ADMIN" | "MEMBER")} className="h-10 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-sm">
                        <option value="MEMBER">Member</option>
                        {selected.members[0]?.role === "OWNER" && <option value="ADMIN">Admin</option>}
                      </select>
                      <button disabled={isSaving} className="h-10 rounded-lg bg-[var(--foreground)] px-4 text-sm font-medium text-[var(--background)] disabled:opacity-50">Invite</button>
                    </div>
                    {invitationToken && (
                      <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-3">
                        <p className="mb-2 text-xs text-[var(--text-secondary)]">You can copy this one-time link for manual delivery. It expires in seven days.</p>
                        <div className="flex items-center gap-2">
                          <code className="min-w-0 flex-1 break-all text-xs">{invitationToken}</code>
                          <button type="button" onClick={() => void copyInvitationToken()} aria-label="Copy invitation token" className="rounded-md border border-[var(--border)] p-2"><Copy size={15} /></button>
                          <Check size={15} className="text-emerald-600" />
                        </div>
                      </div>
                    )}
                  </form>
                )}
                {loadedOrganizationId === selected.id && invitations.length > 0 && (
                  <div className="mt-5 border-t border-[var(--border)] pt-4">
                    <h3 className="mb-2 text-xs font-semibold text-[var(--text-primary)]">Pending invitations</h3>
                    <div className="space-y-2">
                      {invitations.map((invitation) => (
                        <div key={invitation.id} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] px-3 py-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs text-[var(--text-primary)]">{invitation.email}</p>
                            <p className="text-[10px] text-[var(--text-muted)]">{invitation.role} · expires {new Date(invitation.expiresAt).toLocaleDateString()}</p>
                            <p className="text-xs text-[var(--text-secondary)]">{mailStatusLabel[invitation.mailStatus]}</p>
                          </div>
                          {selected.members[0]?.role !== "MEMBER" && (
                            <button type="button" onClick={() => void handleRevokeInvitation(invitation.id)} className="shrink-0 text-[10px] text-[var(--danger)]">Revoke</button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
              {["OWNER", "ADMIN"].includes(selected.members[0]?.role ?? "") && (
                <OrganizationAudit key={selected.id} organizationId={selected.id} />
              )}
            </div>
          )}
        </div>
      )}
        </main>
      </AppShell>
    </AuthGuard>
  );
}
