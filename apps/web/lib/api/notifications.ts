import { apiRequest } from "@/lib/api/client";

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string | null;
  resourceType: string | null;
  resourceId: string | null;
  workspaceId: string | null;
  contentId: string | null;
  readAt: string | null;
  createdAt: string;
}

interface ApiEnvelope<T> {
  data: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    unreadCount: number;
  };
}

export async function getNotifications(unreadOnly = false) {
  return apiRequest<ApiEnvelope<NotificationItem[]>>(
    `/notifications?limit=50&unreadOnly=${unreadOnly}`,
    { method: "GET", requiresAuth: true },
  );
}

export async function markNotificationRead(id: string) {
  return apiRequest<ApiEnvelope<{ id: string; read: boolean }>>(
    `/notifications/${encodeURIComponent(id)}/read`,
    { method: "PATCH", requiresAuth: true },
  );
}

export async function markAllNotificationsRead() {
  return apiRequest<ApiEnvelope<{ updated: number }>>(
    "/notifications/read-all",
    { method: "PATCH", requiresAuth: true },
  );
}
