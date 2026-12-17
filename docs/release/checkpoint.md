# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Hosted CI, Security and Production images passed at `6e669c1` for B-14 settings. F-15–21 provider integrations are at `8395d23`.
- B-12/H-24 archives and attachment import are on `82e6d3`. Fixed its hosted fixture typecheck on `9cc976e`.
- Public product and guide pages, dashboard onboarding, observability and release automation are on `900a794`. Hosted CI, Security and Production images passed, including the Bash rollout regression.
- Managed AWS and R2 definitions, TLS, worker readiness, recovery and tracing are on `5995aa3`. All four hosted workflows passed after the embedding fixture fix at `faba2b9`.
- Security and recovery batch `d97138c` passed all four hosted workflows, including Redis/S3 fixtures, encrypted recovery, browser/accessibility and load checks. Latest migration `20261217150000_dead_letter_resolutions`.
- This batch adds real two-user browser isolation in hosted CI, private API cache protection and the CodeQL file and document changes. The three token-digest findings were reviewed in the access runbook. Local production web p95 was 84 ms under bounded load and 26 ms in a short soak.
- Hosted quality, browser smoke, accessibility, Security, infrastructure and images passed at `f6ed942`. The new two-user job hit Playwright’s unsupported Ubuntu 26.04 image. Pinned that job to the same Ubuntu 24.04 runner used by the passing browser jobs.
- PostgreSQL 17 client fix `e4be8e3` resolved the backup version mismatch. CI run 50046448556 passed quality, browser smoke, accessibility, repository integration and encrypted backup/isolated restore; two-user real API isolation was still running at review. Security, infrastructure and images passed at that code head.
- All 240 primary and 444 supplemental rows are marked implemented. Acceptance evidence updated at `d4b2efa`. Next verify all hosted checks at the latest documentation head, especially real API isolation; resolve failures and record exact-head results. Live provider acceptance, credentials, protected environments and deployment remain pending.
- External acceptance still needs live providers, queues, storage and deployment.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
