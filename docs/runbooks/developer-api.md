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

## Outgoing webhooks

Set the same 32-byte hexadecimal `INTEGRATION_CREDENTIAL_KEY` on the API and worker. In Outgoing webhooks, choose a team workspace and event types. Record the signing secret when the endpoint is created. The worker sends JSON to public HTTPS destinations, with the event ID, event type, workspace ID, content ID and occurrence time.

Verify the `v1` HMAC-SHA256 signature in `X-Cortexa-Signature` against the exact bytes `X-Cortexa-Timestamp + "." + X-Cortexa-Delivery + "." + rawBody`. Reject timestamps outside a five-minute window and compare signatures in constant time. Persist successfully processed delivery IDs before acknowledging. Automatic retries and manual replay keep the same delivery ID and use a fresh timestamp. Use delivery history to inspect receiver failures and replay a failed event after recovery.

## Source integrations

In Organizations, owners and admins can connect a GitHub repository README or a Notion Markdown page to a workspace. Give the GitHub token Contents read permission for that repository, or grant the Notion integration read access to the page. Store tokens through the management panel. The API and worker use the same `INTEGRATION_CREDENTIAL_KEY` as outgoing webhooks. [GitHub README API](https://docs.github.com/en/rest/repos/contents#get-a-repository-readme) · [Notion Markdown API](https://developers.notion.com/reference/retrieve-page-markdown)

Healthy connections sync daily. Temporary failures retry up to three times with backoff. Use the status, failure reason and counters to investigate persistent failures and queue a sync. Replace an expired credential from the panel. Disconnect clears Cortexa's stored credential and leaves the imported note in the workspace. Revoke provider access separately when the token should stop working on the provider.

### Rotate the integration encryption key

Deploy the new `INTEGRATION_CREDENTIAL_KEY` together with `INTEGRATION_PREVIOUS_CREDENTIAL_KEY` on all API and worker instances. New writes use the new key. The workers can still read records encrypted under the previous key.

On a trusted host, run `pnpm --filter api integration:rotate --kind webhook` and repeat with `--kind integration`. Dry-run is the default. Repeat with `--apply`, following each returned cursor with `--after ID`. Concurrent connection edits are preserved. Verify all pages report zero remaining records to rotate on a subsequent dry-run before removing the previous key. This operation preserves webhook signing secrets and provider access tokens. Rotate those separately when access itself needs revocation.
