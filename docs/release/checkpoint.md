# PR #47 continuation checkpoint

- Branch: `codex/cortexa-v1-production-release`. Base `95e3fd6` fixes the Prisma transaction test mock and passed hosted CI, Security and Production images.
- F-15–21 published at `8395d23`. Added GitHub README and Notion page connections, encrypted credentials, scoped versions, retries and health controls.
- B-14 adds audited organization and workspace descriptions and a single default team workspace. Latest migration `20261217110000_workspace_profile_settings`.
- Next implement B-12/H-24 organization archives and original attachment import, then close frontend, security, infrastructure and operations requirements.
- External acceptance still needs live providers, queues and storage.

See the [implementation checklist](./implementation-checklist.md) and [acceptance matrix](./acceptance.md). Keep PR #47 in draft.
