# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Latest implementation adds workspace-scoped content links and backlinks, source navigation and personal export integration.
- Verified predecessor: `db7685f69d8c04df556663bb4973830dd258c3b6`. All ten hosted checks passed for rich version history and restored-file scanning gates.
- Latest migration: `20261216190000_content_links`. Both endpoints must belong to the same workspace at the database level.
- Evidence: 31 database integration tests cover link direction, cross-tenant rejection, deduplication, activity, export and trashed targets. Browser smoke uses a simulated API.
- Next unfinished task: B-12 portable workspace JSON import/export. Preserve scoped folders, blocks, tags and links with fresh IDs. Continue organization archives, capture and document workflows. Live Redis, Web Push, R2, Resend and ClamAV acceptance remains open.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
