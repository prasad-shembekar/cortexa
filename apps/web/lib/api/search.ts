import { apiRequest } from "@/lib/api/client";

export type SearchEntityType = "CONTENT" | "FOLDER" | "ATTACHMENT";

export interface SearchResult {
  entityType: SearchEntityType;
  entityId: string;
  contentId?: string;
  title?: string;
  description?: string | null;
  name?: string;
  originalFileName?: string;
  extension?: string;
  mimeType?: string;
  contentType?: string;
  snippet?: string;
  createdAt: string;
  updatedAt: string;
  score: number;
}

export interface SearchResponse {
  data: SearchResult[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface ApiEnvelope<T> {
  data: T;
}

export async function searchInformation(
  query: string,
  page = 1,
  limit = 20,
  type?: SearchEntityType,
): Promise<SearchResponse> {
  const normalizedQuery = query.trim();
  if (normalizedQuery.length < 2 || normalizedQuery.length > 100) {
    throw new Error("Search must be between 2 and 100 characters.");
  }

  const params = new URLSearchParams({
    q: normalizedQuery,
    page: String(page),
    limit: String(limit),
  });
  if (type) params.set("type", type);

  const response = await apiRequest<ApiEnvelope<SearchResponse>>(
    `/search?${params.toString()}`,
    { method: "GET", requiresAuth: true },
  );

  if (!Array.isArray(response?.data?.data) || !response.data.meta) {
    throw new Error("The search service returned an invalid response.");
  }
  return response.data;
}
