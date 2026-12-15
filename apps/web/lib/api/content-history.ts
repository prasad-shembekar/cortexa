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
): Promise<ContentComment> {
  const response = await apiRequest<ApiEnvelope<ContentComment>>(
    `/content/${encodeURIComponent(contentId)}/comments`,
    { method: "POST", body: JSON.stringify({ body, parentCommentId }), requiresAuth: true },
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
