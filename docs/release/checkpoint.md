# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Latest implementation: the account lifecycle and workspace notifications commit at this branch head.
- Verified predecessor: `8baa5aba9696a54eae5af434831d503d3b3d9f1f`. Its hosted checks were green.
- Current delivery: account verification and recovery, profile preferences, owner-reauthenticated transfer, bounded personal export, and scoped in-app mentions.
- Database: `20261215130000_account_lifecycle` and `20261215140000_workspace_notifications`.
- Evidence: 22 targeted Jest tests and 22 PGLite/pgvector integration tests passed, including token misuse, replay, session revocation, ownership transfer, private export, mentions, and revoked-member inbox isolation. Live Resend and two-organization browser acceptance still require verification.
- Next unfinished task: A-08 account erasure. Design a durable purge that revokes sessions immediately, preserves shared team content with an anonymized author reference, rejects orphaning a sole-owner organization, and safely removes private object storage and derived indexes. Then finish B-04 channel preferences and C-02 fail-closed malware scanning and quarantine. No release gate has been waived.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
