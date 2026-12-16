# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Latest implementation is the ClamAV quarantine commit at this branch head.
- Predecessor: `8ac2d0f2054f503e2a22427047017e10d3fb4b94`. Its hosted browser recovery test could fill the login form before navigation. The current test waits for the recovery page.
- Current delivery: recovery and verification, profile preferences, ownership transfer, bounded personal export, scoped mentions, and malware scan gating.
- Database: `20261215130000_account_lifecycle`, `20261215140000_workspace_notifications`, and `20261216100000_attachment_quarantine`.
- Evidence: 22 PGLite/pgvector integration tests passed. Browser smoke uses a simulated API, and scanner protocol tests use a simulated daemon. Live Resend, current ClamAV signatures and two-organization real-service browser acceptance remain unverified.
- Next unfinished task: A-08 account erasure. Implement a durable purge that revokes sessions, anonymizes shared attribution, prevents orphaning sole-owner organizations, and removes private objects and indexes. B-04 channel preferences and C-07 clean-only thumbnail generation also remain open.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
