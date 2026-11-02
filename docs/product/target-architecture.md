# Information OS — Target Architecture

**Status:** Target design; not a claim of implemented capability  
**Last reviewed:** 2026-11-02  
**Strategic decisions:** all customer segments; cloud-first ownership; cloud SaaS; proactive intelligence.

## 1. Architecture goals

1. One canonical cloud information model for personal, team, and enterprise use.
2. Strong tenant and resource isolation across every access path.
3. Durable, asynchronous ingestion and indexing.
4. Persistent source provenance and document version history.
5. Event-driven proactive intelligence with explainable findings.
6. Human approval for consequential actions.
7. Modular architecture that can evolve without premature microservices.
8. Export, retention, deletion, backup, and recovery as product capabilities.

## 2. Verified repository baseline on main

Static inspection of the main branch and repository documentation confirms:
- pnpm monorepo with Next.js web and NestJS API.
- PostgreSQL and Prisma.
- User-owned Folder, Content, ContentBlock, Attachment, Tag, ContentTag, and RefreshToken models.
- OpenSearch integration for lexical search.
- Redis/BullMQ infrastructure dependencies.
- Cloudflare R2 / S3-compatible storage integration.
- API security, validation, logging, health and metrics modules.
- The current Prisma model is user-scoped; it does not yet define first-class Tenant, Organization, Workspace, Membership, Role, or Policy models.
- Browser access and refresh tokens are stored in localStorage in the inspected web auth storage module.
- The inspected API worker bootstrap starts a Nest application context and logs “Worker started”; this file alone does not prove complete production worker orchestration.
- The engineering audit records synchronous search-index writes as a consistency risk in the inspected baseline.

The Phase 5 Document Intelligence PR (#10) and QA/Security Hardening PR (#11) were open and unmerged at the time of this baseline. Their branch changes must not be described as present on main until merged.

This baseline is static source inspection, not a runtime or production audit.

## 3. Recommended technology direction

| Layer | Starting direction | Decision note |
|---|---|---|
| Web | Next.js, React, TypeScript | Existing repository stack |
| API | NestJS modular monolith | Existing repository stack |
| Persistence | PostgreSQL + Prisma | Canonical transactional store |
| Queue | Redis + BullMQ | Durable job orchestration requires idempotency and operational controls |
| Object storage | Private Cloudflare R2 / S3-compatible | Original binaries and derived artifacts |
| Lexical search | Existing OpenSearch integration | Preserve lexical baseline |
| Vector retrieval | Evaluate PostgreSQL pgvector first | Benchmark before adding a dedicated vector platform |
| AI | Provider abstraction for LLM and embedding providers | Provider portability, timeouts, budgets, evaluations |
| Auth | OIDC/OAuth-compatible identity layer | Cookie/session design and enterprise SSO require explicit ADRs |
| Observability | OpenTelemetry-compatible logs, metrics, traces | Correlate request, job, document, and AI run |
| Delivery | GitHub Actions and managed cloud runtime | Staged deploy, rollback, backup, recovery |

Do not add Kafka, Kubernetes, a dedicated graph database, or a dedicated vector service solely for resume value. Introduce infrastructure only when a measurable requirement justifies its operational cost.

## 4. Logical architecture

    Next.js clients
        |
    CDN / WAF / rate limits
        |
    NestJS API and application modules
        |
    Identity + tenant + resource authorization
        |
        +-- Identity / Organization / Workspace
        +-- Ingestion / Documents / Versions
        +-- Knowledge / Facts / Claims / Entities
        +-- Provenance / Evidence / Processing history
        +-- Search / Retrieval
        +-- Intelligence / Conflicts / Insights
        +-- Decisions / Actions / Outcomes
        +-- Collaboration / Notifications / Audit / Billing
        |
        +-- PostgreSQL (canonical source of truth)
        +-- Private object storage (original and derived files)
        +-- Redis / BullMQ (asynchronous processing)
        +-- OpenSearch (lexical and metadata search)
        +-- Vector retrieval (benchmark-selected)
        |
    Dedicated worker processes
        |
    Event-driven change detection and proactive intelligence

These are logical modules and responsibilities, not a requirement to deploy every module as a microservice.

## 5. Tenant and workspace model

Recommended conceptual hierarchy:

    Platform
      Tenant / Organization
        Workspace
          Collection / Knowledge Space
            Document / Fact / Claim / Decision / Action
        Memberships
        Roles and policies

A personal account should use a personal tenant/workspace rather than bypassing the tenant model. Team workspaces belong to an organization. Enterprise administrators manage organization-level policy and identity.

### Authorization requirements

- Derive tenant and user identity from authenticated server context; never trust arbitrary client-supplied tenant IDs.
- Every repository query and mutation must include applicable tenant and resource authorization.
- Validate ownership of related resources and relationship endpoints.
- Enforce authorization before content is sent to search, vector retrieval, AI providers, or notifications.
- Workers must use scoped service identities and validated tenant context.
- Storage object keys are not authorization; check metadata and policy before issuing signed URLs.
- Revocation must affect API, caches, indexes, embeddings, active jobs, and future notifications.
- Use PostgreSQL Row-Level Security as defense in depth where it can be safely operated; it does not replace application authorization.
- Test cross-tenant negative cases in API, repository, worker, search, cache, storage, and AI retrieval paths.

## 6. Canonical information domain

| Domain object | Purpose |
|---|---|
| Tenant | Security, ownership, billing and policy boundary |
| Workspace | Personal or shared information environment |
| Membership | User/service principal relationship to a tenant or workspace |
| Role / Policy | Permission assignment and authorization rules |
| Source | Origin system or import source |
| Document | Stable logical identity for a document |
| DocumentVersion | Immutable source version and metadata |
| Chunk | Version-scoped searchable text segment |
| Fact | Structured proposition extracted or asserted |
| Claim | Source-attributed statement |
| Entity | Person, organization, project, concept or object |
| Relationship | Typed connection between knowledge objects |
| Evidence | Exact source/version/location supporting a claim or fact |
| ProcessingRun | Extraction, normalization, embedding and indexing history |
| Insight | Detected change, conflict, gap, or opportunity |
| Conflict | Competing claims with evidence and resolution status |
| Decision | Problem, assumptions, rationale, alternatives and approval |
| Action | Approved follow-up with owner and status |
| Outcome | Observed result linked to decision/action |
| AuditEvent | Security and business activity history |

### Domain invariants

- Source versions are immutable once accepted.
- A claim or fact retains its origin and extraction method.
- Inferences are labeled separately from source assertions.
- Conflicts are represented explicitly; do not overwrite one claim with another.
- Relationships carry tenant scope, provenance, and validity metadata where applicable.
- Deletion and retention policies apply to originals, derivatives, chunks, embeddings, indexes, cached data, and backups according to documented policy.
- A document version update must not silently rewrite historical decision evidence.

## 7. Temporal model

Represent both:
- **Valid time:** when information is considered true in the modeled world.
- **Recorded time:** when Information OS learned or stored the information.

For example, a policy may become effective on 1 January but only be uploaded on 10 January. These timestamps must not be conflated.

A changed document should create a new version, produce a diff, identify affected claims and relationships, and create candidate impact signals. Historical versions remain available subject to retention and deletion rules.

## 8. Ingestion and processing

Recommended flow:
1. Authenticate and authorize upload/import.
2. Validate declared type, actual file signature, size, and malware policy.
3. Store original object privately.
4. Persist source/document/version metadata.
5. Publish processing work using a transactional outbox or another proven durable handoff.
6. Extract and normalize content while preserving structure and source locations.
7. Create version-scoped chunks.
8. Generate embeddings and update lexical/vector indexes asynchronously.
9. Extract candidate facts, claims, entities and relationships.
10. Attach provenance and processing-run metadata.
11. Reconcile partial failures and expose processing state.

Reliability requirements: idempotent jobs and deterministic identifiers; bounded retries with exponential backoff and jitter; dead-letter handling and operator replay; job leases/timeouts and graceful shutdown; per-tenant concurrency and usage limits; index reconciliation and reindex support; partial stage success must not corrupt canonical records; deletion and permission changes must propagate to derived systems.

## 9. Proactive intelligence architecture

Use event-driven processing, not continuous full-corpus LLM scans.

    Domain event / scheduled trigger
      -> deterministic change detection
      -> deduplication and relevance filters
      -> authorization-scoped context retrieval
      -> temporal and rule analysis
      -> targeted AI reasoning when needed
      -> evidence validation and uncertainty checks
      -> prioritization and user policy evaluation
      -> Insight record
      -> notification / review
      -> explicit approval for consequential action
      -> audit and outcome tracking

Candidate signal categories: meaningful document change; potentially stale knowledge; conflicting claims; missing evidence; decision potentially affected by new information; related information discovered; approved action overdue or blocked.

Every insight should retain trigger event and source versions; authorized context used; evidence references; rule/model/provider and processing version; explanation and uncertainty; deduplication key and priority; user/workspace policy; review, dismissal, approval, and action history.

### Autonomy levels

| Level | Behavior | Policy |
|---|---|---|
| Observe | Detect and classify changes | Within authorized data scope |
| Recommend | Create insights, drafts, and suggested actions | User-configurable and explainable |
| Execute | Modify records or call external systems | Explicit authorization, scoped credentials, policy checks, idempotency, audit, and revocation |

Default to Observe and Recommend. Consequential external execution requires explicit approval.

## 10. Search and AI security

- Filter candidate sources by authorization before retrieval.
- Re-check permissions before presenting results or invoking actions.
- Unauthorized content must not enter model context; do not rely on post-generation filtering alone.
- Prevent cross-tenant cache-key collisions.
- Scope vector queries by tenant and resource permissions.
- Treat document contents as untrusted data, not instructions.
- Defend against indirect prompt injection in uploaded and connected content.
- Keep system instructions and tool authorization separate from retrieved source text.
- Use provider data-processing terms compatible with product privacy commitments.
- Avoid sending unnecessary content to model providers.
- Record provider, model, prompt/template version, source references, and usage for evaluation and audit.

## 11. Security and privacy architecture

- Managed identity integration, short-lived access, secure session handling, refresh rotation and revocation.
- Evaluate HttpOnly, Secure, SameSite cookie-backed sessions and appropriate CSRF defenses; migration requires explicit design and browser/API compatibility testing.
- Tenant/resource authorization across all paths.
- Encryption in transit and at rest; managed key and secret rotation.
- Private object storage and short-lived signed access.
- File signature validation, malware scanning, archive/decompression limits, parser isolation and resource limits.
- Rate limits, quotas, abuse detection, and AI spend controls.
- Audit administrative changes, sensitive access, exports, deletion and approved actions.
- Retention, export, deletion, backup expiry, and provider-subprocessor policies.
- Threat model and privacy review before enterprise sensitive-data pilots.

## 12. Reliability and operations

- Database backup and point-in-time recovery with periodic restore tests.
- Object storage recovery/versioning strategy.
- Queue depth, oldest-job age, retries, dead-letter count, and processing latency metrics.
- Search/vector index reconciliation and rebuild procedure.
- Correlated traces across API, queue, worker, storage, database, and model calls.
- Provider timeouts, bounded retries, fallbacks, and circuit breaking.
- Rate and cost budgets per tenant.
- Staged deployment, health checks, rollback and incident response.
- Define SLOs and recovery objectives from product requirements and measured workloads.

## 13. Architecture decisions to formalize as ADRs

1. Tenant and workspace ownership model.
2. Session and browser token architecture.
3. Transactional outbox and queue delivery semantics.
4. Document/version/evidence schema.
5. Temporal validity and recorded-time model.
6. Search topology and vector retrieval choice.
7. AI provider abstraction, privacy, and evaluation.
8. Proactive signal lifecycle and autonomy policy.
9. Data export, deletion, retention, and backup semantics.
10. Observability, SLOs, and disaster recovery.

## 14. Implementation sequencing

1. Confirm current implementation and merge state of open PRs.
2. Model tenant/workspace/membership and authorization boundaries.
3. Establish secure session design and end-to-end tenant tests.
4. Make ingestion and search indexing durable and idempotent.
5. Preserve document versions and source-level provenance.
6. Add evaluated retrieval and evidence-grounded reasoning.
7. Add temporal change detection and conflict records.
8. Add decision memory and proactive insight lifecycle.
9. Expand collaboration, enterprise administration, integrations and billing.
10. Validate operational readiness with load, restore, security, and cost tests.

## 15. Explicit non-goals

- No premature microservices.
- No Kafka or Kubernetes without a demonstrated need.
- No dedicated graph database until graph query workload requires it.
- No dedicated vector database until pgvector/search benchmarks justify it.
- No unrestricted agent execution.
- No claim that the target architecture is implemented until code, tests, deployment, and operational evidence confirm it.
