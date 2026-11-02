import { apiRequest } from "@/lib/api/client";

export interface FolderItem {
  id: string;
  name: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  parentFolderId?: string | null;
  isFavorite?: boolean;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface FolderListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface FolderListResponse {
  data: FolderItem[];
  meta: FolderListMeta;
}

export interface GetFoldersParams {
  page?: number;
  limit?: number;
  sortBy?: "createdAt" | "updatedAt" | "name" | "sortOrder";
  order?: "asc" | "desc";
  archived?: boolean;
}

export interface CreateFolderInput {
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  parentFolderId?: string;
}

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  timestamp: string;
  requestId?: string;
  data: T;
  meta?: FolderListMeta;
}

function assertValidFolder(
  folder: FolderItem | null | undefined,
  message: string,
): FolderItem {
  if (!folder?.id) {
    throw new Error(message);
  }

  return folder;
}

export async function getFolders(
  params: GetFoldersParams = {},
): Promise<FolderListResponse> {
  const page = params.page ?? 1;
  const limit = params.limit ?? 10;

  const searchParams = new URLSearchParams();
  searchParams.set("page", String(page));
  searchParams.set("limit", String(limit));
  searchParams.set("sortBy", params.sortBy ?? "updatedAt");
  searchParams.set("order", params.order ?? "desc");

  if (params.archived !== undefined) {
    searchParams.set("archived", String(params.archived));
  }

  const response = await apiRequest<ApiEnvelope<FolderItem[]>>(
    `/folders?${searchParams.toString()}`,
    {
      method: "GET",
      requiresAuth: true,
    },
  );

  if (!Array.isArray(response?.data)) {
    throw new Error("Invalid folder list response received from the API.");
  }

  return {
    data: response.data,
    meta: response.meta ?? {
      page,
      limit,
      total: response.data.length,
      totalPages: Math.ceil(response.data.length / limit),
    },
  };
}

export async function getTrashFolders(
  page = 1,
  limit = 100,
): Promise<FolderListResponse> {
  const response = await apiRequest<ApiEnvelope<FolderItem[]>>(
    `/folders/trash?page=${page}&limit=${limit}`,
    { method: "GET", requiresAuth: true },
  );
  if (!Array.isArray(response?.data)) {
    throw new Error("Invalid folder trash response received from the API.");
  }
  return {
    data: response.data,
    meta: response.meta ?? {
      page,
      limit,
      total: response.data.length,
      totalPages: Math.ceil(response.data.length / limit),
    },
  };
}

export async function restoreDeletedFolder(id: string): Promise<FolderItem> {
  if (!id) throw new Error("Folder ID is required.");
  const response = await apiRequest<ApiEnvelope<FolderItem>>(
    `/folders/${encodeURIComponent(id)}/restore-deleted`,
    { method: "POST", requiresAuth: true },
  );
  return assertValidFolder(
    response?.data,
    "The API did not return the restored folder.",
  );
}

export async function createFolder(
  input: CreateFolderInput,
): Promise<FolderItem> {
  const response = await apiRequest<ApiEnvelope<FolderItem>>("/folders", {
    method: "POST",
    body: JSON.stringify(input),
    requiresAuth: true,
  });

  return assertValidFolder(
    response?.data,
    "Folder was created but the API did not return a folder ID.",
  );
}
