# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. C-06 through C-08 add bounded Tesseract OCR and private, digest-bound PDF first-page and image previews.
- Latest migration: `20261216200000_attachment_visual_preview`.
- Evidence: 34 database tests and 25 document-processing tests pass locally. Native worker and provider acceptance remain pending.
- Next unfinished task: C-09/C-10 bulk ingestion and durable processing progress. Full organization archives and importing original attachment bytes remain open under B-12 and H-24.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
