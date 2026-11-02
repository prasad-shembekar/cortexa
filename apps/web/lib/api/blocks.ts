import { apiRequest } from "@/lib/api/client";

export type BlockType =
  | "PARAGRAPH" | "HEADING" | "CHECKLIST" | "QUOTE" | "CODE"
  | "IMAGE" | "TABLE" | "DIVIDER" | "BOOKMARK" | "EMBED" | "CALLOUT";

export interface ContentBlock {
  id: string;
  contentId: string;
  parentBlockId: string | null;
  type: BlockType;
  sortOrder: number;
  collapsed: boolean;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

interface ApiEnvelope<T> { data: T; }

function assertBlock(value: ContentBlock | null | undefined): ContentBlock {
  if (!value?.id) throw new Error("The API returned an invalid content block.");
  return value;
}

export async function getContentBlocks(contentId: string): Promise<ContentBlock[]> {
  if (!contentId) throw new Error("Content ID is required.");
  const response = await apiRequest<ApiEnvelope<ContentBlock[]>>(
    `/content/${encodeURIComponent(contentId)}/blocks`,
    { method: "GET", requiresAuth: true },
  );
  if (!Array.isArray(response?.data)) throw new Error("Invalid block list response.");
  return response.data;
}

export async function createContentBlock(input: {
  contentId: string; type: BlockType; sortOrder: number; data: Record<string, unknown>;
}): Promise<ContentBlock> {
  const response = await apiRequest<ApiEnvelope<ContentBlock>>("/blocks", {
    method: "POST", body: JSON.stringify(input), requiresAuth: true,
  });
  return assertBlock(response?.data);
}

export async function updateContentBlock(
  id: string, input: Partial<Pick<ContentBlock, "type" | "sortOrder" | "data">>,
): Promise<ContentBlock> {
  const response = await apiRequest<ApiEnvelope<ContentBlock>>(
    `/blocks/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(input), requiresAuth: true },
  );
  return assertBlock(response?.data);
}

export async function deleteContentBlock(id: string): Promise<void> {
  await apiRequest(`/blocks/${encodeURIComponent(id)}`, {
    method: "DELETE", requiresAuth: true,
  });
}

export async function reorderContentBlocks(blocks: Array<{ id: string; sortOrder: number }>): Promise<ContentBlock[]> {
  const response = await apiRequest<ApiEnvelope<ContentBlock[]>>("/blocks/reorder", {
    method: "PATCH", body: JSON.stringify({ blocks }), requiresAuth: true,
  });
  if (!Array.isArray(response?.data)) throw new Error("Invalid block reorder response.");
  return response.data;
}
