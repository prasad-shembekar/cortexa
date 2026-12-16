# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. C-09/C-10 add scoped attachment batch manifests with individual retry and live scan/extraction state. C-06 through C-08 are on the PR at `0dc74be`.
- Latest migration: `20261216210000_attachment_batches`.
- Evidence: 35 database tests pass locally, including cross-user batch denial and recovery from partial upload. Native OCR, scanner and R2 staging acceptance remain pending.
- Next unfinished task: C-11 classification, C-12 shared processing and storage quotas, C-13 retries and C-14 dead-letter inspection around existing replay. Full organization archives and original attachment import remain open under B-12 and H-24.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
