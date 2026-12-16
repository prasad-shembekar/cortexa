# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Latest implementation adds self-service account erasure with a durable personal workspace purge.
- Verified predecessor: `61fbbd6d4c46680868e70cbc86d5989c2b9238ee`. All ten hosted checks passed, including browser smoke and PostgreSQL/OpenSearch integration.
- Current delivery: recovery and verification, profile preferences, ownership transfer, bounded personal export, scoped mentions, malware scan gating, opt-in notification email, durable R2 cleanup, and erasure with session invalidation and pseudonymous shared attribution.
- Latest database migration: `20261216130000_account_erasure`.
- Evidence: erasure regressions cover password confirmation, sole-owner rejection, session invalidation, removal of private database rows, durable search and R2 deletion intents, and preservation of shared work. Browser smoke uses a simulated API. Live Resend, R2 deletion, current ClamAV signatures, and two-organization real-service browser acceptance remain unverified.
- Next unfinished task: A-09 complete personal export. Replace the interactive metadata-only limit with a durable archive job that includes approved attachment bytes and supports large workspaces. B-04 push preferences and C-07 clean-only thumbnails remain open.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
