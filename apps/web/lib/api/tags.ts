import { apiRequest } from "@/lib/api/client";

export interface TagItem {
  id: string;
  name: string;
  color?: string | null;
  createdAt: string;
  updatedAt: string;
}
interface ApiEnvelope<T> { data: T; }

export async function getTags(): Promise<TagItem[]> {
  const response = await apiRequest<ApiEnvelope<TagItem[]>>("/tags", {
    method: "GET", requiresAuth: true,
  });
  if (!Array.isArray(response?.data)) throw new Error("Invalid tag list response.");
  return response.data;
}

export async function getContentTags(contentId: string): Promise<TagItem[]> {
  const response = await apiRequest<ApiEnvelope<TagItem[]>>(
    `/content/${encodeURIComponent(contentId)}/tags`,
    { method: "GET", requiresAuth: true },
  );
  if (!Array.isArray(response?.data)) throw new Error("Invalid content tags response.");
  return response.data;
}

export async function createTag(name: string, color?: string): Promise<TagItem> {
  const response = await apiRequest<ApiEnvelope<TagItem>>("/tags", {
    method: "POST", body: JSON.stringify({ name, color }), requiresAuth: true,
  });
  if (!response?.data?.id) throw new Error("The API did not return the created tag.");
  return response.data;
}

export async function assignTag(contentId: string, tagId: string): Promise<void> {
  await apiRequest(`/content/${encodeURIComponent(contentId)}/tags/${encodeURIComponent(tagId)}`, {
    method: "POST", requiresAuth: true,
  });
}

export async function removeTag(contentId: string, tagId: string): Promise<void> {
  await apiRequest(`/content/${encodeURIComponent(contentId)}/tags/${encodeURIComponent(tagId)}`, {
    method: "DELETE", requiresAuth: true,
  });
}
