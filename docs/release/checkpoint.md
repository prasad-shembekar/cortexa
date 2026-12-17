# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Hosted CI, Security and Production images passed at `6e669c1` for B-14 settings. F-15–21 provider integrations are at `8395d23`.
- B-12/H-24 archives and attachment import are on `82e6d3`. Fixed its hosted fixture typecheck on `9cc976e`.
- This batch adds public product and guide pages, moves the signed-in dashboard to `/dashboard`, protects the Prometheus scrape, adds queue and AI operational metrics, and adds release publishing, promotion, rollback and backup scripts. Latest migration `20261217130000_operational_usage_window`.
- Passed local typecheck, lint, API and web builds, 46 PGLite tests, browser smoke and six accessibility checks. Verify hosted Bash rollout checks on the new head.
- Next complete managed-service definitions, recovery and index rebuild automation, tracing and error tracking, remaining security and release evidence.
- External acceptance still needs live providers, queues, storage and deployment.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
