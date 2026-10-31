import { apiRequest } from "@/lib/api/client";
import { clearTokens, getRefreshToken, setTokens } from "@/lib/auth/storage";

import type { AuthTokens, AuthUser, RegisterResponse } from "./types";

interface LoginInput {
  email: string;
  password: string;
}

interface RegisterInput {
  email: string;
  displayName: string;
  password: string;
}

interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  timestamp: string;
  requestId?: string;
  data: T;
}

export async function login(input: LoginInput): Promise<AuthTokens> {
  const response = await apiRequest<ApiEnvelope<AuthTokens>>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });

  if (!response?.data?.accessToken || !response?.data?.refreshToken) {
    throw new Error(
      "Login succeeded but the server did not return valid authentication tokens.",
    );
  }

  const tokens = response.data;

  setTokens(tokens);

  return tokens;
}

export async function register(
  input: RegisterInput,
): Promise<RegisterResponse> {
  const response = await apiRequest<ApiEnvelope<RegisterResponse>>(
    "/auth/register",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );

  return response.data;
}

export async function getCurrentUser(): Promise<AuthUser> {
  const response = await apiRequest<ApiEnvelope<AuthUser>>("/auth/me", {
    method: "GET",
    requiresAuth: true,
  });

  return response.data;
}

export async function logout(): Promise<void> {
  const refreshToken = getRefreshToken();

  try {
    if (refreshToken) {
      await apiRequest("/auth/logout", {
        method: "POST",
        body: JSON.stringify({
          refreshToken,
        }),
      });
    }
  } finally {
    clearTokens();
  }
}

export async function logoutAll(): Promise<void> {
  try {
    await apiRequest("/auth/logout-all", {
      method: "POST",
      requiresAuth: true,
    });
  } finally {
    clearTokens();
  }
}
