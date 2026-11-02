let accessToken: string | null = null;

/**
 * Access tokens are intentionally held only in memory.
 * Refresh credentials are stored by the API in an HttpOnly cookie and
 * are never readable by browser JavaScript.
 */
export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string): void {
  accessToken = token;
}

export function clearTokens(): void {
  accessToken = null;
}
