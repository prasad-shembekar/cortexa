# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Added workspace storage reservations and UTC processing quotas for upload, manual retry and version restore, plus usage in the attachment panel.
- Latest migration: `20261216230000_workspace_attachment_quota`.
- Evidence: 37 database tests and 13 attachment unit tests pass locally. Classification and audited replay are on the PR at `dc9fc0d`.
- Next unfinished task: C-15 quarantine retention, C-16/C-17 verification, then D-01 through D-07 persistent summaries. B-12/H-24 organization archives and original attachment import remain open.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
