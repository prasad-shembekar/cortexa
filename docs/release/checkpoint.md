# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Hosted CI, Security and Production images passed at `6e669c1` for B-14 settings. F-15–21 provider integrations are at `8395d23`.
- B-12/H-24 archives and attachment import are on `82e6d3`. Fixed its hosted fixture typecheck on `9cc976e`.
- Public product and guide pages, dashboard onboarding, observability and release automation are on `900a794`. Hosted CI, Security and Production images passed, including the Bash rollout regression.
- This batch adds managed AWS and R2 definitions, TLS validation, worker readiness, scoped search and embedding recovery, scheduled backup, alert routing and OTLP traces. Latest migration `20261217140000_research_trace_context`.
- Local targeted tests, 47 PGLite tests, typecheck, lint, builds and Compose config passed. Verify hosted Terraform validation and regressions for this batch.
- Next finish credential rotation, terminal queue retention and security access-review evidence. Reconcile overlapping M/P and acceptance rows and run release regression.
- External acceptance still needs live providers, queues, storage and deployment.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
