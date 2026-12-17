import { apiRequest } from "@/lib/api/client";

export type OrganizationRole = "OWNER" | "ADMIN" | "MEMBER";

export async function transferOrganizationOwnership(organizationId: string, memberId: string, currentPassword: string) {
  return apiRequest(`/organizations/${encodeURIComponent(organizationId)}/ownership/${encodeURIComponent(memberId)}`, {
    method: "POST",
    body: JSON.stringify({ currentPassword }),
    requiresAuth: true,
  });
}

export function requestOrganizationDeletion(organizationId: string, name: string, currentPassword: string) {
  return apiRequest(`/organizations/${encodeURIComponent(organizationId)}/deletion`, {
    method: "POST",
    body: JSON.stringify({ name, currentPassword }),
    requiresAuth: true,
  });
}

export function saveOrganizationSettings(
  organizationId: string,
  settings: { name: string; description: string; makeDefault?: boolean },
  workspaceId?: string,
) {
  const organization = encodeURIComponent(organizationId);
  const target = workspaceId ? `/workspaces/${encodeURIComponent(workspaceId)}` : "";
  return apiRequest(`/organizations/${organization}${target}/settings`, {
    method: "PATCH", body: JSON.stringify(settings), requiresAuth: true,
  });
}
export type InvitationMailStatus = "MANUAL" | "QUEUED" | "SENDING" | "SENT" | "FAILED";

export interface OrganizationWorkspace {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  slug: string;
  isDefault: boolean;
}

export interface OrganizationMember {
  id: string;
  role: OrganizationRole;
  createdAt: string;
  user: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
  };
}

export interface Organization {
  id: string;
  name: string;
  description: string;
  slug: string;
  members: Array<{ role: OrganizationRole }>;
  workspaces: OrganizationWorkspace[];
}

interface ApiEnvelope<T> {
  data: T;
}

export function getOrganizations(): Promise<ApiEnvelope<Organization[]>> {
  return apiRequest("/organizations", { method: "GET", requiresAuth: true });
}

export function createOrganization(name: string): Promise<ApiEnvelope<Organization>> {
  return apiRequest("/organizations", {
    method: "POST",
    body: JSON.stringify({ name }),
    requiresAuth: true,
  });
}

export function createWorkspace(
  organizationId: string,
  name: string,
): Promise<ApiEnvelope<OrganizationWorkspace>> {
  return apiRequest(`/organizations/${encodeURIComponent(organizationId)}/workspaces`, {
    method: "POST",
    body: JSON.stringify({ name }),
    requiresAuth: true,
  });
}

export function getOrganizationMembers(
  organizationId: string,
): Promise<ApiEnvelope<OrganizationMember[]>> {
  return apiRequest(
    `/organizations/${encodeURIComponent(organizationId)}/members`,
    { method: "GET", requiresAuth: true },
  );
}

export function inviteOrganizationMember(
  organizationId: string,
  email: string,
  role: Exclude<OrganizationRole, "OWNER">,
): Promise<ApiEnvelope<{
  id: string;
  email: string;
  role: OrganizationRole;
  expiresAt: string;
  invitationToken: string;
  mailStatus: InvitationMailStatus;
}>> {
  return apiRequest(
    `/organizations/${encodeURIComponent(organizationId)}/invitations`,
    {
      method: "POST",
      body: JSON.stringify({ email, role }),
      requiresAuth: true,
    },
  );
}

export function acceptOrganizationInvitation(
  token: string,
): Promise<ApiEnvelope<{ organizationId: string; organizationName: string; role: OrganizationRole }>> {
  return apiRequest("/organizations/invitations/accept", {
    method: "POST",
    body: JSON.stringify({ token }),
    requiresAuth: true,
  });
}

export interface OrganizationInvitation {
  id: string;
  email: string;
  role: OrganizationRole;
  expiresAt: string;
  createdAt: string;
  mailStatus: InvitationMailStatus;
}

export function getOrganizationInvitations(
  organizationId: string,
): Promise<ApiEnvelope<OrganizationInvitation[]>> {
  return apiRequest(
    `/organizations/${encodeURIComponent(organizationId)}/invitations`,
    { method: "GET", requiresAuth: true },
  );
}

export function revokeOrganizationInvitation(
  organizationId: string,
  invitationId: string,
): Promise<ApiEnvelope<{ id: string; revoked: boolean }>> {
  return apiRequest(
    `/organizations/${encodeURIComponent(organizationId)}/invitations/${encodeURIComponent(invitationId)}`,
    { method: "DELETE", requiresAuth: true },
  );
}

export function updateOrganizationMemberRole(
  organizationId: string,
  memberId: string,
  role: "ADMIN" | "MEMBER",
): Promise<ApiEnvelope<OrganizationMember>> {
  return apiRequest(
    `/organizations/${encodeURIComponent(organizationId)}/members/${encodeURIComponent(memberId)}`,
    { method: "PATCH", body: JSON.stringify({ role }), requiresAuth: true },
  );
}

export function removeOrganizationMember(
  organizationId: string,
  memberId: string,
): Promise<ApiEnvelope<{ id: string; removed: boolean }>> {
  return apiRequest(
    `/organizations/${encodeURIComponent(organizationId)}/members/${encodeURIComponent(memberId)}`,
    { method: "DELETE", requiresAuth: true },
  );
}
