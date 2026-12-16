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

export async function getContentVersions(contentId: string): Promise<ContentVersion[]> {
  const response = await apiRequest<ApiEnvelope<ContentVersion[]>>(
    `/content/${encodeURIComponent(contentId)}/versions`,
    { method: "GET", requiresAuth: true },
  );
  return response.data;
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
