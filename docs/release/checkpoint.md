# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Latest implementation adds atomic bulk archive, unarchive, move, trash and restore from the library and trash.
- Verified predecessor: `db7685f69d8c04df556663bb4973830dd258c3b6`. All ten hosted checks passed for rich version history and restored-file scanning gates.
- Latest migration: `20261216180000_version_files`. Retained files are available to personal export and follow workspace erasure. Restored files require their original digest and a fresh malware scan.
- Evidence: database regressions cover atomic rejection of mixed-tenant selections, destination validation, idempotent retries, move history and search and activity synchronization. Browser smoke exercises archive and restore with a simulated API.
- Next unfinished task: B-11 directed content relationships and backlinks. Use same-workspace paired keys, source navigation and export integration. Then continue knowledge import/export, capture, and document workflows. Live Redis, Web Push, R2, Resend and ClamAV acceptance remains open.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
