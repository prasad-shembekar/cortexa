import type { AuthTokens } from "./types";

const ACCESS_TOKEN_KEY = "information-os.access-token";
const REFRESH_TOKEN_KEY = "information-os.refresh-token";

function getValidStoredToken(key: string): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  const token = window.localStorage.getItem(key);

  if (!token || token === "undefined" || token === "null") {
    return null;
  }

  return token;
}

export function getAccessToken(): string | null {
  return getValidStoredToken(ACCESS_TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  return getValidStoredToken(REFRESH_TOKEN_KEY);
}

export function setTokens(tokens: AuthTokens): void {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);

  window.localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
}

export function clearTokens(): void {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
}
