# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Latest implementation is the notification email preference commit at this branch head.
- Verified predecessor: `42971448af5d657d988e244c7491f1630b06c431`. All ten hosted checks passed, including the corrected browser recovery test and PostgreSQL/OpenSearch integration.
- Current delivery: recovery and verification, profile preferences, ownership transfer, bounded personal export, scoped mentions, malware scan gating, and opt-in workspace notification email.
- Database: `20261215130000_account_lifecycle`, `20261215140000_workspace_notifications`, `20261216100000_attachment_quarantine`, and `20261216110000_notification_email`.
- Evidence: 22 PGLite/pgvector integration tests passed. Browser smoke uses a simulated API, and scanner protocol tests use a simulated daemon. Live Resend, current ClamAV signatures and two-organization real-service browser acceptance remain unverified.
- Next unfinished task: A-08 account erasure. Implement a durable purge that revokes sessions, anonymizes shared attribution, prevents orphaning sole-owner organizations, and removes private objects and indexes. B-04 channel preferences and C-07 clean-only thumbnail generation also remain open.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
