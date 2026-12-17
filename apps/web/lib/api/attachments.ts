import { apiFetch, apiRequest } from "@/lib/api/client";

export type DocumentClassification =
  | "INVOICE" | "AGREEMENT" | "RESEARCH" | "MEETING_NOTES"
  | "DATASET" | "IMAGE" | "MEDIA" | "GENERAL";

export interface AttachmentItem {
  id: string;
  contentId: string;
  originalFileName: string;
  extension: string;
  mimeType: string;
  size: number;
  storageProvider: string;
  processingStatus: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  classification?: DocumentClassification | null;
  classificationOverride?: DocumentClassification | null;
  scanState?: 'PENDING' | 'CLEAN' | 'QUARANTINED';
  quarantineCleanupAt?: string | null;
  processingError?: string | null;
  processedAt?: string | null;
  path: string;
  thumbnailPath?: string | null;
  checksum?: string | null;
  metadata?: unknown;
  createdAt: string;
  updatedAt: string;
}

export interface AttachmentListResponse {
  data: AttachmentItem[];
  meta: {
    total: number;
  };
}

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  timestamp: string;
  requestId?: string;
  data: T;
  meta?: {
    total: number;
  };
}

function normalizeAttachmentList(
  response: ApiEnvelope<AttachmentItem[]>,
): AttachmentListResponse {
  if (!Array.isArray(response?.data)) {
    throw new Error("Invalid attachment list response received from the API.");
  }

  return {
    data: response.data,
    meta: response.meta ?? { total: response.data.length },
  };
}

export async function getAttachments(): Promise<AttachmentListResponse> {
  const response = await apiRequest<ApiEnvelope<AttachmentItem[]>>(
    "/attachments",
    {
      method: "GET",
      requiresAuth: true,
    },
  );

  return normalizeAttachmentList(response);
}

export async function getContentAttachments(
  contentId: string,
): Promise<AttachmentItem[]> {
  if (!contentId) {
    throw new Error("Content ID is required.");
  }

  const response = await apiRequest<ApiEnvelope<AttachmentItem[]>>(
    `/content/${contentId}/attachments`,
    {
      method: "GET",
      requiresAuth: true,
    },
  );

  if (!Array.isArray(response?.data)) {
    throw new Error("Invalid content attachment response received from the API.");
  }

  return response.data;
}

export async function deleteAttachment(id: string): Promise<void> {
  if (!id) {
    throw new Error("Attachment ID is required.");
  }

  await apiRequest(`/attachments/${id}`, {
    method: "DELETE",
    requiresAuth: true,
  });
}

export async function uploadAttachment(
  contentId: string,
  file: File,
): Promise<AttachmentItem> {
  if (!contentId) {
    throw new Error("Content ID is required.");
  }

  if (!file) {
    throw new Error("File is required.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("contentId", contentId);

  const response = await apiRequest<ApiEnvelope<AttachmentItem>>(
    "/attachments/upload",
    {
      method: "POST",
      body: formData,
      requiresAuth: true,
    },
  );

  if (!response?.data?.id) {
    throw new Error("The API did not return the uploaded attachment.");
  }

  return response.data;
}

export interface AttachmentChunkItem {
  id: string;
  chunkIndex: number;
  text: string;
  characterCount: number;
  metadata?: unknown;
}

export async function downloadAttachment(attachment: AttachmentItem) {
  const response = await apiFetch(`/attachments/${encodeURIComponent(attachment.id)}/download`, {
    requiresAuth: true,
  });
  if (!response.ok) throw new Error("This file could not be downloaded.");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = attachment.originalFileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export async function retryAttachment(id: string) {
  await apiRequest(`/attachments/${encodeURIComponent(id)}/retry`, {
    method: "POST",
    requiresAuth: true,
  });
}

export async function getAttachmentChunks(id: string): Promise<AttachmentChunkItem[]> {
  if (!id) throw new Error("Attachment ID is required.");
  const response = await apiRequest<ApiEnvelope<AttachmentChunkItem[]>>(
    `/attachments/${id}/chunks`,
    { method: "GET", requiresAuth: true },
  );
  if (!Array.isArray(response?.data)) {
    throw new Error("Invalid extracted document response received from the API.");
  }
  return response.data;
}
