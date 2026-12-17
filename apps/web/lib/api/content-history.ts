import { apiRequest } from "@/lib/api/client";

export interface ContentComment {
  id: string;
  body: string;
  editedAt: string | null;
  createdAt: string;
  author: {
    id: string;
    displayName: string;
    avatarUrl: string | null;
  };
  replies?: ContentComment[];
}

export interface ContentVersion {
  id: string;
  versionNumber: number;
  createdAt: string;
  createdBy: { id: string; displayName: string };
  snapshot: {
    title?: string;
    description?: string | null;
    type?: string;
    visibility?: string;
    folderId?: string | null;
    format?: number;
  };
}

interface ApiEnvelope<T> {
  data: T;
}

export async function editContentComment(contentId: string, commentId: string, body: string) {
  const response = await apiRequest<ApiEnvelope<ContentComment>>(
    `/content/${encodeURIComponent(contentId)}/comments/${encodeURIComponent(commentId)}`,
    { method: "PATCH", body: JSON.stringify({ body }), requiresAuth: true },
  );
  return response.data;
}

export async function deleteContentComment(contentId: string, commentId: string) {
  await apiRequest(`/content/${encodeURIComponent(contentId)}/comments/${encodeURIComponent(commentId)}`, {
    method: "DELETE", requiresAuth: true,
  });
}

export async function getContentComments(contentId: string): Promise<ContentComment[]> {
  const response = await apiRequest<ApiEnvelope<ContentComment[]>>(
    `/content/${encodeURIComponent(contentId)}/comments`,
    { method: "GET", requiresAuth: true },
  );
  return response.data;
}

export async function createContentComment(
  contentId: string,
  body: string,
  parentCommentId?: string,
  mentionUserIds?: string[],
): Promise<ContentComment> {
  const response = await apiRequest<ApiEnvelope<ContentComment>>(
    `/content/${encodeURIComponent(contentId)}/comments`,
    { method: "POST", body: JSON.stringify({ body, parentCommentId, mentionUserIds }), requiresAuth: true },
  );
  return response.data;
}

export interface MentionCandidate {
  id: string;
  displayName: string;
}

export async function getMentionCandidates(contentId: string, query: string, signal: AbortSignal) {
  const response = await apiRequest<ApiEnvelope<MentionCandidate[]>>(
    `/content/${encodeURIComponent(contentId)}/mention-candidates?q=${encodeURIComponent(query)}`,
    { requiresAuth: true, signal },
  );
  return response.data;
}

export async function getContentVersions(contentId: string, before?: number): Promise<ContentVersion[]> {
  const query = new URLSearchParams({ compact: "true" });
  if (before) query.set("before", String(before));
  const response = await apiRequest<ApiEnvelope<ContentVersion[]>>(
    `/content/${encodeURIComponent(contentId)}/versions?${query}`,
    { method: "GET", requiresAuth: true },
  );
  return response.data;
}

export type VersionItemComparison = {
  total: number;
  changes: { id: string; before: string | null; current: string | null }[];
};

export async function compareContentVersion(contentId: string, versionId: string) {
  const { data } = await apiRequest<ApiEnvelope<{
    blocks: VersionItemComparison | null;
    attachments: VersionItemComparison | null;
  }>>(`/content/${encodeURIComponent(contentId)}/versions/${encodeURIComponent(versionId)}/comparison`, {
    requiresAuth: true,
  });
  return data;
}

export async function restoreContentVersion(
  contentId: string,
  versionId: string,
): Promise<void> {
  await apiRequest<ApiEnvelope<unknown>>(
    `/content/${encodeURIComponent(contentId)}/versions/${encodeURIComponent(versionId)}/restore`,
    { method: "POST", requiresAuth: true },
  );
}
