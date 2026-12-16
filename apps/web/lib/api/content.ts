import { apiRequest } from "@/lib/api/client";

export type ContentType =
  | "NOTE"
  | "BOOKMARK"
  | "PDF"
  | "IMAGE"
  | "VIDEO"
  | "AUDIO"
  | "AI_SUMMARY";

export type Visibility = "PRIVATE" | "SHARED" | "PUBLIC";

export interface ContentItem {
  id: string;
  title: string;
  description?: string | null;
  type: ContentType;
  visibility?: Visibility;
  favorite?: boolean;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  folderId?: string | null;
}

export type BulkContentAction = "ARCHIVE" | "UNARCHIVE" | "TRASH" | "RESTORE" | "MOVE";

export async function applyBulkContent(ids: string[], action: BulkContentAction, folderId?: string | null) {
  const response = await apiRequest<{ data: { changedIds: string[] } }>("/content/bulk", {
    method: "POST", requiresAuth: true,
    body: JSON.stringify({ ids, action, folderId }),
  });
  return response.data.changedIds;
}

export interface CreateContentInput {
  title: string;
  description?: string;
  type: ContentType;
  visibility: Visibility;
  folderId?: string;
}

export type CreateContentResponse = ContentItem;

export interface UpdateContentInput {
  title?: string;
  description?: string;
  type?: ContentType;
  visibility?: Visibility;
  folderId?: string | null;
}

export interface ContentListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ContentListResponse {
  data: ContentItem[];
  meta: ContentListMeta;
}

export interface GetContentParams {
  page?: number;
  limit?: number;
  search?: string;
  type?: ContentType;
  visibility?: Visibility;
  folderId?: string;
  favorite?: boolean;
  archived?: boolean;
  sortBy?: "title" | "createdAt" | "updatedAt";
  order?: "asc" | "desc";
}

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  timestamp: string;
  requestId?: string;
  data: T;
  meta?: ContentListMeta;
}

function assertValidContent(
  content: ContentItem | null | undefined,
  message: string,
): ContentItem {
  if (!content?.id) {
    throw new Error(message);
  }

  return content;
}

/**
 * Create a new information item.
 */
export async function createContent(
  input: CreateContentInput,
): Promise<CreateContentResponse> {
  const response = await apiRequest<ApiEnvelope<CreateContentResponse>>(
    "/content",
    {
      method: "POST",
      body: JSON.stringify(input),
      requiresAuth: true,
    },
  );

  return assertValidContent(
    response?.data,
    "Content was created but the API did not return a content ID.",
  );
}

/**
 * Fetch paginated information.
 *
 * The API layer normalizes the backend response so
 * callers always receive a stable ContentListResponse.
 */
export async function getContent(
  params: GetContentParams = {},
): Promise<ContentListResponse> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 10;
  const sortBy = params.sortBy ?? "updatedAt";
  const order = params.order ?? "desc";

  const searchParams = new URLSearchParams();

  searchParams.set("page", String(page));
  searchParams.set("limit", String(limit));
  searchParams.set("sortBy", sortBy);
  searchParams.set("order", order);

  if (params.search) {
    searchParams.set("search", params.search);
  }

  if (params.type) {
    searchParams.set("type", params.type);
  }

  if (params.visibility) {
    searchParams.set("visibility", params.visibility);
  }

  if (params.folderId) {
    searchParams.set("folderId", params.folderId);
  }

  if (params.favorite !== undefined) {
    searchParams.set("favorite", String(params.favorite));
  }

  if (params.archived !== undefined) {
    searchParams.set("archived", String(params.archived));
  }

  const response = await apiRequest<ApiEnvelope<ContentItem[]>>(
    `/content?${searchParams.toString()}`,
    {
      method: "GET",
      requiresAuth: true,
    },
  );

  if (!Array.isArray(response?.data)) {
    throw new Error("Invalid content list response received from the API.");
  }

  if (!response.meta) {
    throw new Error("Content list response is missing pagination metadata.");
  }

  return {
    data: response.data,
    meta: response.meta,
  };
}

export async function getTrashContent(
  page = 1,
  limit = 100,
): Promise<ContentListResponse> {
  const response = await apiRequest<ApiEnvelope<ContentItem[]>>(
    `/content/trash?page=${page}&limit=${limit}`,
    { method: "GET", requiresAuth: true },
  );
  if (!Array.isArray(response?.data) || !response.meta) {
    throw new Error("Invalid trash response received from the API.");
  }
  return { data: response.data, meta: response.meta };
}

export async function restoreDeletedContent(id: string): Promise<ContentItem> {
  if (!id) throw new Error("Content ID is required.");
  const response = await apiRequest<ApiEnvelope<ContentItem>>(
    `/content/${encodeURIComponent(id)}/restore-deleted`,
    { method: "POST", requiresAuth: true },
  );
  return assertValidContent(
    response?.data,
    "The API did not return the restored information item.",
  );
}

/**
 * Fetch a single information item by ID.
 */
export async function getContentById(id: string): Promise<ContentItem> {
  if (!id) {
    throw new Error("Content ID is required.");
  }

  const response = await apiRequest<ApiEnvelope<ContentItem>>(
    `/content/${id}`,
    {
      method: "GET",
      requiresAuth: true,
    },
  );

  return assertValidContent(
    response?.data,
    "The API did not return a valid information item.",
  );
}

/**
 * Update an information item.
 */
export async function updateContent(
  id: string,
  input: UpdateContentInput,
): Promise<ContentItem> {
  if (!id) {
    throw new Error("Content ID is required.");
  }

  const response = await apiRequest<ApiEnvelope<ContentItem>>(
    `/content/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
      requiresAuth: true,
    },
  );

  return assertValidContent(
    response?.data,
    "The API did not return the updated information item.",
  );
}

/**
 * Toggle the favorite state of an information item.
 */
export async function toggleFavorite(id: string): Promise<ContentItem> {
  if (!id) {
    throw new Error("Content ID is required.");
  }

  const response = await apiRequest<ApiEnvelope<ContentItem>>(
    `/content/${id}/favorite`,
    {
      method: "POST",
      requiresAuth: true,
    },
  );

  return assertValidContent(
    response?.data,
    "The API did not return the updated information item.",
  );
}

/**
 * Archive an information item.
 */
export async function archiveContent(id: string): Promise<ContentItem> {
  if (!id) {
    throw new Error("Content ID is required.");
  }

  const response = await apiRequest<ApiEnvelope<ContentItem>>(
    `/content/${id}/archive`,
    {
      method: "POST",
      requiresAuth: true,
    },
  );

  return assertValidContent(
    response?.data,
    "The API did not return the archived information item.",
  );
}

/**
 * Restore an archived information item.
 */
export async function restoreContent(id: string): Promise<ContentItem> {
  if (!id) {
    throw new Error("Content ID is required.");
  }

  const response = await apiRequest<ApiEnvelope<ContentItem>>(
    `/content/${id}/restore`,
    {
      method: "POST",
      requiresAuth: true,
    },
  );

  return assertValidContent(
    response?.data,
    "The API did not return the restored information item.",
  );
}

/**
 * Soft-delete an information item.
 */
export async function deleteContent(id: string): Promise<void> {
  if (!id) {
    throw new Error("Content ID is required.");
  }

  await apiRequest(`/content/${id}`, {
    method: "DELETE",
    requiresAuth: true,
  });
}

/**
 * Duplicate an information item.
 */
export async function duplicateContent(id: string): Promise<ContentItem> {
  if (!id) {
    throw new Error("Content ID is required.");
  }

  const response = await apiRequest<ApiEnvelope<ContentItem>>(
    `/content/${id}/duplicate`,
    {
      method: "POST",
      requiresAuth: true,
    },
  );

  return assertValidContent(
    response?.data,
    "The API did not return the duplicated information item.",
  );
}
