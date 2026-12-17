# Cortexa — Complete SaaS Product & Engineering Roadmap

> **Product direction:** Complete AI-native knowledge SaaS. MVP is not the final destination.
> **Delivery model:** Two implementation PRs from the post-#36 baseline, followed by verified public deployment.
> **Status:** First implementation merged in [PR #46](https://github.com/prasad-shembekar/cortexa/pull/46). Final implementation in progress.

## 1. Product vision

Cortexa turns scattered digital information into structured, connected, searchable, understandable and actionable knowledge for individuals and teams.

The platform lifecycle is:

`Capture → Organize → Process → Understand → Connect → Retrieve → Collaborate → Automate`

The target product includes personal knowledge management, team workspaces, document intelligence, grounded AI, knowledge graphs, collaboration, subscriptions, integrations and agentic workflows.

## 2. Engineering principles

- PostgreSQL remains the transactional source of truth.
- Keep the NestJS modular monolith until independently scaling a domain is justified.
- All user and organization resource access must be authorized at the repository boundary.
- Never infer tenant access from an identifier supplied by a client.
- Existing personal content must remain private during organization/workspace migrations.
- Derived systems (OpenSearch, vectors, caches and previews) must be rebuildable.
- Long-running work must be asynchronous, idempotent, retryable and observable.
- Every feature includes API, UI, validation, tests, accessibility and documentation.
- A feature is not complete because its schema or placeholder endpoint exists.
- Production readiness requires staging and production verification, not only passing CI.

## 3. Current platform foundation — implemented

| Capability | Current status |
|---|---|
| pnpm monorepo, Next.js and NestJS | Implemented |
| PostgreSQL, Prisma and migrations | Implemented |
| JWT authentication and refresh-token persistence | Implemented |
| Content, blocks, folders and tags | Implemented |
| Attachment storage adapter and Cloudflare R2 integration | Implemented |
| Document extraction and asynchronous processing foundation | Implemented |
| OpenSearch lexical indexing and search outbox | Implemented |
| Embedding outbox, provider abstraction and pgvector retrieval | Implemented |
| Hybrid search and RAG assistant backend | Implemented |
| Search and assistant frontend | Implemented |
| CI, PostgreSQL integration, browser smoke and accessibility checks | Implemented |
| CodeQL and dependency audit workflow | Implemented |

The existence of these foundations does not mean every production operating path, provider integration, recovery drill or user journey has been verified.

## 4. PR 1 — Team workspaces and the core knowledge lifecycle

**Branch:** `codex/saas-workspaces`

**Baseline:** [Merged PR #36](https://github.com/prasad-shembekar/cortexa/pull/36) and the personal workspace migration already on main.

The first tranche covers isolation and the day-to-day team knowledge lifecycle. PR 2 owns the remaining product capabilities and release readiness listed below. “First half” is a split by delivery scope; it does not express estimated effort.

### 4.1 Organization and workspace control plane

- [x] Organization and workspace schema.
- [x] Organization create/list APIs.
- [x] Workspace create/list APIs.
- [x] OWNER / ADMIN / MEMBER roles.
- [x] Hashed, expiring, single-use email-bound invitations.
- [x] Invitation acceptance flow.
- [x] Organization management UI.
- [x] Initial authorization tests and ADR.
- [x] Member role management and removal with last-owner protection.
- [x] Invitation revocation and pending-invitation management.
- [x] Workspace selection in the existing shell with request-level membership checks.
- [x] Explicit workspace ownership for content, folders and tags.
- [x] Workspace scope for content, folders, blocks, tags, attachments, search, chunks and embeddings.
- [x] Personal workspace migration and backfill (already on main).
- [x] Repository isolation and membership-revocation regressions, and browser coverage for workspace switching.
- [ ] Full live cross-tenant browser journey across two authenticated users and production-equivalent services.
- [x] Resend invitation delivery with transactional queuing, bounded retries, and manual link fallback.
- [ ] Live invitation delivery verification with a verified sending domain.

**Security gate:** organization membership alone must never grant access to another user's existing personal content. Shared content is not enabled until every resource and derived index is workspace-scoped.

### 4.2 Collaboration and history

- [x] Content version snapshot schema.
- [x] Snapshot capture before content updates.
- [x] Version listing and restore API.
- [x] Discussion/comment schema and owner-scoped API.
- [x] Content history frontend panel.
- [x] Team-shared discussions and version history. Comment authors retain edit and delete rights on their own comments.
- [x] In-app notifications for replies to team comments.
- [x] Team mention autocomplete, deduplicated in-app delivery, and workspace-aware links.
- [ ] Full live browser acceptance for mentions and linked notifications across separate organizations.
- [x] Field-by-field comparison of stored version details with the current record.
- [ ] Richer block and attachment snapshots and restoration.
- [ ] Activity feed and organization audit viewer.
- [x] Notification schema and authenticated inbox API.
- [x] Notification inbox frontend.
- [ ] Email and push notification delivery preferences.

### 4.3 Document intelligence

- [x] Text and supported document extraction foundation.
- [x] Document processing outbox and worker foundation.
- [x] Chunking and embedding pipeline foundation.
- [ ] Verify OCR processing and quota behavior against production dependencies in staging.
- [x] Upload file signature validation (already on main).
- [x] ClamAV scan integration, persistent quarantine state, and access gating for downloads, extraction and AI.
- [ ] Verify real-daemon scanning, signature updates and quarantine recovery in staging.
- [x] Thumbnail and preview generation workers.
- [x] Bulk ingestion and batch status.
- [x] Extraction method, chunk counts and text preview (already on main).
- [x] Authorized file downloads and retry of failed extraction from the attachment UI.
- [x] Document classification and operational recovery for dispatcher dead letters.
- [x] Library import and export, durable personal and organization archives, and original file import.

### 4.4 AI knowledge platform

- [x] Embedding provider abstraction.
- [x] Vector retrieval foundation.
- [x] Hybrid lexical + semantic retrieval.
- [x] RAG assistant with citations and untrusted-source handling.
- [x] On-demand AI summaries grounded in scoped document excerpts, with citations.
- [x] Configurable and persistent summaries.
- [x] Automatic tagging and categorization.
- [x] Entity extraction and knowledge graph.
- [x] Relationship exploration UI.
- [x] Persistent AI memory with user controls and provenance.
- [x] Research workflows and multi-step agents.
- [x] Agent tool permissions, approval gates, audit and cost controls.
- [x] Retrieval evaluation dataset and quality regression suite.

### 4.5 SaaS monetization and platform

- [x] Billing provider integration and webhook verification.
- [x] Plans, trials, subscriptions and cancellation lifecycle.
- [x] Entitlements and feature gating.
- [x] Usage metering and quota enforcement.
- [x] API keys with scoped permissions and rotation.
- [x] Webhooks with signing, retries and replay protection.
- [x] Third-party integrations and integration credentials.
- [x] Developer API documentation and admin analytics.
- [x] Organization and workspace profiles, default workspace, billing and developer settings.

### 4.6 Frontend product completeness

- [x] Organization management page.
- [x] Invitation acceptance page.
- [x] Notification inbox.
- [x] Content discussion and version history panel.
- [x] Active workspace selector and workspace-aware library, search, assistant, and trash.
- [x] Discussions, history, and existing organization member, invitation and role controls.
- [x] Billing, plan and usage pages.
- [x] Integration and API-key management.
- [x] AI summaries, graph and agent workflow experiences.
- [ ] Complete loading, error, empty, responsive and accessible states.

## 5. PR 2 — Remaining SaaS capabilities and production readiness

**Status:** In progress on `codex/cortexa-v1-production-release`. The open items under Section 4 are part of PR 2, together with every gate below. Verify the public release after PR 2 is approved and merged.

### 5.1 Deployment and infrastructure

- [ ] Production Dockerfiles and non-root runtime images for web, API and worker.
- [ ] Staging and production environments.
- [ ] Cloud deployment architecture and infrastructure as code.
- [ ] Managed PostgreSQL with TLS, connection pooling and backup policy.
- [ ] OpenSearch production security, access controls and snapshots.
- [ ] Redis authentication, TLS, persistence and network isolation.
- [ ] R2 production bucket policies, lifecycle and encryption settings.
- [ ] Secret manager integration and secret rotation.
- [ ] Domain, TLS, reverse proxy and secure headers.
- [ ] CI/CD deployment gates, migrations and rollback strategy.
- [ ] Release versioning and deployment smoke tests.

### 5.2 Security and compliance

- [ ] HttpOnly/Secure/SameSite cookie session design and CSRF protection.
- [x] Refresh-token family/reuse detection and session/device management.
- [ ] Tenant isolation review across every API, query, index and worker.
- [ ] Upload content validation, malware scanning and safe download headers.
- [ ] Rate limits by user, organization and expensive AI operation.
- [ ] API key hashing, scopes, rotation and revocation.
- [ ] Webhook signature verification and replay prevention.
- [ ] PII handling, retention, deletion and export workflows.
- [ ] Security incident response and access-review runbooks.
- [ ] Review CodeQL findings and publish code scanning results where enabled.

### 5.3 Reliability and operations

- [ ] Worker concurrency, graceful shutdown and backpressure.
- [ ] Queue retries, dead-letter inspection, replay and retention automation.
- [ ] Outbox lag and indexing reconciliation dashboards.
- [ ] Database backup and tested restore.
- [ ] Disaster recovery and recovery-time objectives.
- [ ] OpenSearch rebuild and vector re-embedding runbooks.
- [ ] Structured logs, error tracking, metrics and distributed tracing.
- [ ] Readiness/liveness probes and dependency health.
- [ ] Alerting and on-call runbooks.
- [ ] Load, soak and failure-injection tests.
- [ ] Performance budgets and cost monitoring.

### 5.4 Release acceptance

- [ ] Full authenticated E2E suite across personal and team workspaces.
- [ ] Cross-tenant isolation tests across all data and AI retrieval paths.
- [ ] Frontend component tests and accessibility regression suite.
- [ ] API unit, integration and contract coverage.
- [ ] Staging deployment and acceptance walkthrough.
- [ ] Backup/restore and rollback drills.
- [ ] Production secrets and provider credentials verified.
- [ ] Production smoke test and operational handover.
- [ ] Public release notes and user documentation.

## 6. Definition of production-ready

Cortexa may be called production-ready only when:

1. All selected product capabilities are implemented end-to-end or explicitly removed from the release scope with a documented decision.
2. Personal and organization data are isolated and tested across APIs, search, vectors, files and background jobs.
3. Critical user journeys work in a deployed staging environment.
4. Security, backups, restore, monitoring, alerting and incident procedures are operational.
5. CI is green on the exact release commit.
6. A production deployment has been verified with real configured infrastructure and provider credentials.

## 7. Execution rules

- Keep both implementation changes consolidated in their respective PRs.
- Implement cohesive feature groups in the existing PR; avoid tiny PR fragmentation.
- Do not merge a draft or claim completion while acceptance criteria are outstanding.
- Fix regressions on the same PR and rerun all affected checks.
- Update this roadmap and the relevant ADRs as implementation changes.
