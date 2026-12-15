import {
  clearTokens,
  getAccessToken,
  setAccessToken,
} from "@/lib/auth/storage";
import { activeWorkspaceId } from "@/lib/api/workspace";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/v1";

interface ApiErrorResponse {
  message?: string | string[];
}

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  timestamp: string;
  requestId?: string;
  data: T;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function getErrorMessage(data: ApiErrorResponse): string {
  if (Array.isArray(data.message)) {
    return data.message.join(", ");
  }

  return data.message ?? "Something went wrong";
}

async function parseResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(getErrorMessage(data ?? {}), response.status);
  }

  return data as T;
}

let refreshPromise: Promise<boolean> | null = null;

async function performRefresh(): Promise<boolean> {
  try {
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      clearTokens();
      return false;
    }

    const envelope = (await response.json()) as ApiEnvelope<{
      accessToken: string;
    }>;

    if (!envelope?.data?.accessToken) {
      clearTokens();
      return false;
    }

    setAccessToken(envelope.data.accessToken);
    return true;
  } catch {
    clearTokens();
    return false;
  }
}

function refreshAccessToken(): Promise<boolean> {
  if (!refreshPromise) {
    const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
    const refresh = Promise.resolve(locks
      ? locks.request("cortexa-refresh-session", performRefresh)
      : performRefresh());
    refreshPromise = refresh.finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

interface RequestOptions extends RequestInit {
  requiresAuth?: boolean;
}

export async function apiFetch(
  path: string,
  options: RequestOptions = {},
): Promise<Response> {
  const { requiresAuth = false, headers, ...requestOptions } = options;
  const requestHeaders = new Headers(headers);

  if (
    !requestHeaders.has("Content-Type") &&
    requestOptions.body &&
    !(requestOptions.body instanceof FormData)
  ) {
    requestHeaders.set("Content-Type", "application/json");
  }

  if (requiresAuth) {
    const workspaceId = activeWorkspaceId();
    if (workspaceId && /^\/(content|folders|tags|blocks|attachments|search|assistant)(?:[/?]|$)/.test(path)) {
      requestHeaders.set("X-Workspace-Id", workspaceId);
    }
    const accessToken = getAccessToken();

    if (accessToken) {
      requestHeaders.set("Authorization", `Bearer ${accessToken}`);
    }
  }

  let response = await fetch(`${API_URL}${path}`, {
    ...requestOptions,
    credentials: "include",
    headers: requestHeaders,
  });

  if (response.status === 401 && requiresAuth) {
    const refreshed = await refreshAccessToken();

    if (!refreshed) {
      clearTokens();
      throw new ApiError("Session expired", 401);
    }

    const newAccessToken = getAccessToken();

    if (newAccessToken) {
      requestHeaders.set("Authorization", `Bearer ${newAccessToken}`);
    }

    response = await fetch(`${API_URL}${path}`, {
      ...requestOptions,
      credentials: "include",
      headers: requestHeaders,
    });
  }

  return response;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  return parseResponse<T>(await apiFetch(path, options));
}
