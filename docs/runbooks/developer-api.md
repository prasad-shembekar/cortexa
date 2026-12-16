# Developer API

Organization owners and admins can create and manage keys in Workspace API keys under Organizations. Choose a workspace, permissions and an expiration. Copy the secret when it appears. Rotation revokes the prior token immediately and preserves its scope and expiry. A key also stops working when its creator loses organization administrator access.

Use the `X-API-Key` header over HTTPS from a server that keeps the secret private. The workspace comes from the key. Requests count toward its daily budget, which resets at midnight UTC.

| Endpoint | Required permission |
| --- | --- |
| `GET /v1/developer/content` | `CONTENT_READ` |
| `GET /v1/developer/content/:id` | `CONTENT_READ` |
| `POST /v1/developer/capture` | `CONTENT_WRITE` |
| `GET /v1/developer/search?q=...` | `SEARCH_READ` |

On a deployed instance, open `/developer-api` for the interactive reference or `/developer-api-json` for the OpenAPI document. A missing, expired or revoked key receives HTTP 401; a missing permission receives 403; a daily limit receives 429.
