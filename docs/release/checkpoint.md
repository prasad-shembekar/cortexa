# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Latest implementation adds portable workspace JSON transfer for documents, editor blocks, folder structure, tags and links.
- Verified predecessor: `db7685f69d8c04df556663bb4973830dd258c3b6`. All ten hosted checks passed for rich version history and restored-file scanning gates.
- Latest migration: `20261216190000_content_links`. Both endpoints must belong to the same workspace at the database level.
- Evidence: 32 database tests cover fresh IDs, workspace isolation, team export roles, referential rollback and link round trips. Browser smoke uses a simulated API.
- Next unfinished task: B-13 authenticated quick capture and browser extension. Complete document intelligence next. Full organization archives and importing original attachment bytes remain open under B-12 and H-24.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
