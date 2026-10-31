import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "@/lib/auth/storage";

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

async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = getRefreshToken();

  if (!refreshToken) {
    return false;
  }

  try {
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        refreshToken,
      }),
    });

    if (!response.ok) {
      clearTokens();
      return false;
    }

    const envelope = (await response.json()) as ApiEnvelope<{
      accessToken: string;
      refreshToken?: string;
    }>;

    if (!envelope?.data?.accessToken) {
      clearTokens();
      return false;
    }

    setTokens({
      accessToken: envelope.data.accessToken,

      /*
       * Some refresh implementations rotate
       * the refresh token while others keep the
       * existing one.
       *
       * Preserve the existing refresh token when
       * the backend doesn't return a new one.
       */
      refreshToken: envelope.data.refreshToken ?? refreshToken,
    });

    return true;
  } catch {
    clearTokens();
    return false;
  }
}

interface RequestOptions extends RequestInit {
  requiresAuth?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { requiresAuth = false, headers, ...requestOptions } = options;

  const requestHeaders = new Headers(headers);

  /*
   * JSON requests get an explicit
   * application/json content type.
   *
   * FormData must NOT receive a manually
   * assigned Content-Type because the browser
   * generates the multipart boundary.
   */
  if (
    !requestHeaders.has("Content-Type") &&
    requestOptions.body &&
    !(requestOptions.body instanceof FormData)
  ) {
    requestHeaders.set("Content-Type", "application/json");
  }

  if (requiresAuth) {
    const accessToken = getAccessToken();

    if (accessToken) {
      requestHeaders.set("Authorization", `Bearer ${accessToken}`);
    }
  }

  let response = await fetch(`${API_URL}${path}`, {
    ...requestOptions,
    headers: requestHeaders,
  });

  /*
   * Access token expired.
   *
   * Refresh once, then retry the original
   * request with the new access token.
   */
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
      headers: requestHeaders,
    });
  }

  return parseResponse<T>(response);
}
