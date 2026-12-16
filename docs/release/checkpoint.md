# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Latest implementation adds durable personal workspace archives and scan-approved originals.
- Verified predecessor: `15ecf4e52827c46b675bbcde6e8015b491382cb3`. All ten hosted checks passed, including browser smoke and PostgreSQL/OpenSearch integration.
- Latest migration: `20261216140000_personal_archive`. A-08 erasure immediately invalidates archive access and schedules object cleanup.
- Evidence: database coverage for a 5,001-record export, scan digest checks, tenant scope, ticket replay and revoked sessions. Browser smoke exercises archive download with a simulated API. Live R2, Resend, ClamAV and authenticated staging acceptance remain open.
- Next unfinished task: A-10 organization deletion. Reuse the existing purge and object cleanup pipeline, move the tenant out of service immediately, and retain scoped deletion evidence. B-04 push preferences and C-07 thumbnails remain open.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
