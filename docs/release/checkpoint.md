# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Latest implementation adds a durable R2 deletion queue for attachments.
- Verified predecessor: `a3905cfa7d23945a8c4d413b90c8a3e6d5df669f`. All ten hosted checks passed, including browser smoke and PostgreSQL/OpenSearch integration.
- Current delivery: recovery and verification, profile preferences, ownership transfer, bounded personal export, scoped mentions, malware scan gating, opt-in workspace notification email, and atomic attachment deletion with retriable object cleanup.
- Latest database migration: `20261216120000_managed_object_deletion`.
- Evidence: deletion regressions cover foreign-workspace rejection, durable cleanup after an R2 outage, and concurrent workers. Browser smoke uses a simulated API, and scanner protocol tests use a simulated daemon. Live Resend, R2 deletion, current ClamAV signatures, and two-organization real-service browser acceptance remain unverified.
- Next unfinished task: A-08 account erasure. Add durable cleanup for in-flight uploads, then implement the purge transaction using the object deletion queue. Revoke sessions, anonymize shared attribution, prevent orphaning sole-owner organizations, and remove private objects and indexes. B-04 push preferences and C-07 clean-only thumbnails also remain open.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
