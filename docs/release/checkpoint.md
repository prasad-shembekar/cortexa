# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Latest implementation adds owner-confirmed organization deletion using the durable workspace purge.
- Verified predecessor: `96dd1ac88f6f9b1624f3f89e13f2fbcfb2584a3b`. All ten hosted checks passed, including personal archive and PostgreSQL/OpenSearch integration.
- Latest migration: `20261216150000_organization_erasure`. The deletion request immediately revokes membership and invitations and queues object and search cleanup.
- Evidence: database tests cover foreign and non-owner denial, wrong password, membership revocation, durable batches and retained sibling data. Browser smoke uses a simulated API. Live R2, Resend, ClamAV and authenticated staging acceptance remain open.
- Next unfinished task: B-04/B-05 browser push preferences and real delivery. Bind subscriptions to active sessions and reuse workspace notifications. Then continue the remaining collaboration and document work.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
