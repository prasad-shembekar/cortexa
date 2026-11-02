# ADR 0019 — Browser refresh sessions use HttpOnly cookies

- **Status:** Proposed; pending CI and integration verification
- **Date:** 2026-11-02
- **Decision owners:** Information OS engineering

## Context

The web application previously persisted both access and refresh bearer tokens in `localStorage`. Any JavaScript executing in the application origin could read those credentials. A successful XSS exploit could therefore exfiltrate a long-lived refresh token and continue minting access tokens.

The API already persists only a hash of each refresh token and performs single-use rotation transactionally. The browser storage model did not provide equivalent protection.

## Decision

- The API sets the refresh token in an `HttpOnly`, `Secure` (in production), `SameSite=Strict` cookie scoped to `/v1/auth`.
- Login and refresh responses return only the short-lived access token in JSON.
- The web client keeps the access token in module memory; it is not persisted to localStorage, sessionStorage, IndexedDB, or cookies.
- The browser sends credentials on API requests. The refresh endpoint rotates the cookie and returns a new access token.
- The client coalesces concurrent refresh attempts into one in-flight request.
- Cookie-mutating login, refresh, and logout endpoints require an exact `Origin` match against configured `CORS_ORIGINS`.
- Logout revokes the refresh token and clears the cookie using the same path and security attributes.

## Consequences

### Benefits

- JavaScript cannot directly read the long-lived refresh credential.
- Refresh token theft through localStorage scraping is removed.
- Existing server-side refresh-token hashing and rotation remain authoritative.
- Concurrent 401 responses do not independently race refresh rotation in the browser client.

### Trade-offs and deployment requirements

- The web application and API must be same-site for `SameSite=Strict` cookie delivery. Prefer first-party subdomains under the same registrable domain.
- Cross-origin requests must use credentials and the API must return an explicit allowlisted origin with credential support; wildcard CORS is not permitted.
- The API must be served over HTTPS in production.
- Access tokens are lost on page reload and are restored by calling the refresh endpoint.
- A future cross-site deployment requires a reviewed BFF or alternative CSRF-protected session design; do not weaken SameSite settings without a threat-model review.

## Verification required

- Browser tests for login, reload/session restoration, refresh rotation, logout, and logout-all.
- Negative tests for missing, malformed, and untrusted Origin headers.
- Verify refresh cookies have HttpOnly, Secure-in-production, SameSite=Strict, and the exact Path.
- Verify no refresh token is present in JSON responses or browser storage.
- Verify expired/revoked/replayed refresh tokens clear the cookie and fail closed.
