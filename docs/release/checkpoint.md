# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Latest implementation adds shared Redis abuse limits to sign-in, registration, verification and recovery.
- Verified predecessor: `b80dfd37e4e2effd69a7a60fc62ee9255e1c3eaa`. All ten hosted checks passed, including tenant deletion and PostgreSQL/OpenSearch integration.
- Latest migration: `20261216160000_browser_push`. Subscription and delivery authorization depends on active sessions and current workspace membership. The API and worker use the same VAPID configuration.
- Evidence: 20 targeted auth and configuration tests passed. Browser push database and smoke regressions use simulated providers. Verify real Redis counters, Web Push, R2, Resend, ClamAV and authenticated staging flows.
- Next unfinished task: B-06 activity and B-07 administrative controls. Preserve the scoped audit feed and add durable workspace events and activity navigation. Then continue B-08/B-09 rich versioning and the remaining collaboration and document work.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
