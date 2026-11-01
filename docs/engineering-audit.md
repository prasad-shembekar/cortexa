# Information OS — Repository Engineering Audit

**Audit baseline:** merged Phase 1/2 engineering foundation on `main`; follow-up validation tracked in PR #7  
**Scope:** Static repository inspection through the GitHub repository API. No code was executed as part of this audit. Findings below are classified by what the checked-in source proves; runtime behavior still requires CI or environment-backed tests.

## Executive summary

The repository has a credible monorepo foundation: a Next.js web application, NestJS API, Prisma/PostgreSQL data model, OpenSearch integration, Cloudflare R2 attachment storage, Redis/BullMQ dependencies, and basic health/metrics endpoints.

The main engineering gap is that several production capabilities are represented by infrastructure or schema but are not yet backed by complete processing flows. Reliability, authorization consistency, automated CI, and frontend security deserve attention before expanding into ingestion and RAG.

## Confirmed findings

### P0/P1 — Reliability and security

1. **Search indexing is synchronous with content mutations.**  
   `ContentService` writes through `ContentRepository` and then calls `SearchIndexService` in the same request path for create/update/delete/archive/restore/favorite/move/duplicate. A search-index failure can therefore make an API request fail after the PostgreSQL mutation has already committed. This creates a partial-success state and no durable retry record is visible in this flow.  
   **Recommended direction:** transactional outbox in PostgreSQL, asynchronous idempotent indexing worker, retry/backoff, dead-letter handling, and reconciliation/reindex support.

2. **Refresh-token rotation is not visibly atomic.**  
   `AuthService.refresh()` reads a token, checks `revokedAt`, then revokes it and issues a replacement in separate operations. Concurrent refresh requests could both pass the initial read before either revocation is observed.  
   **Recommended direction:** conditional single-use consumption (for example, update-many where `revokedAt IS NULL` and require count=1) inside a transaction, with token-family/reuse detection.

3. **Browser tokens are stored in localStorage.**  
   `apps/web/lib/auth/storage.ts` stores access and refresh tokens in browser localStorage. This exposes bearer tokens to JavaScript executing in the origin; an XSS vulnerability could therefore expose them. This is a risk assessment, not evidence that an XSS vulnerability currently exists.  
   **Recommended direction:** evaluate an HttpOnly, Secure, SameSite cookie-based refresh/session design; keep access-token lifetime short and add CSRF protections appropriate to the chosen cookie model.

4. **[Addressed in this audit branch] Folder ID-based routes lacked tenant ownership checks.**  
   The original controller passed only folder IDs to service methods; the repository looked up and mutated folders without scoping by user ID. This was a confirmed cross-user authorization gap, not merely a repository-style concern. The merged engineering changes pass the authenticated user ID through the controller and service, scope repository lookups by `userId`, validate parent-folder ownership on create/update, and scope child-folder tree queries by user. The merged Phase 1/2 implementation includes repository-level negative tests for cross-user access and foreign parent folders.  
   **Validation:** the regression tests are now on `main`. The first CI run for the merge stopped at lint, so typecheck, unit tests, and build were skipped; the consolidated follow-up PR is correcting the lint failures and will rerun the full workflow.

### P1 — Background processing

5. **The worker is currently a bootstrap shell, not a demonstrated job-processing system.**  
   `WorkerModule` imports logging, Redis, BullMQ configuration, and Prisma. The inspected module registers no queue-specific processors/consumers. `worker.ts` starts an application context and logs “Worker started”.  
   **Recommended direction:** register named queues and processors, define typed job payloads, idempotency, retry/backoff, concurrency limits, graceful shutdown, and job observability. Do not treat the current worker bootstrap as completed ingestion infrastructure.

6. **The current search implementation is lexical, not semantic.**  
   The inspected OpenSearch mapping contains text/keyword/date fields and the repository uses `multi_match`, filename matching, and wildcard matching. No vector field, embedding generation, or hybrid/vector retrieval path was found in the inspected search implementation.  
   **Recommended direction:** add ingestion/chunking/embedding pipeline first, then vector/hybrid retrieval with relevance evaluation. Preserve lexical search as a baseline.

### P2 — Quality and maintainability

7. **[Addressed in this audit branch] No GitHub Actions workflow existed at the audit baseline.**  
   The merged engineering baseline adds `.github/workflows/ci.yml` for frozen-lockfile installation, Prisma generation, lint, typecheck, API unit tests, and build. PR #7 adds explicit Prisma schema validation and API coverage reporting. A migration-status check is not configured because the checked-in Prisma migrations directory currently contains only the provider lock file and no SQL migrations.

8. **Test coverage visible in the repository is API-only and small in scope.**  
   The tree contains six API spec files: environment validation, attachment service, content service, folder service, health controller, and search service. No web test files or E2E test files were found by the filename scan.  
   **Recommended direction:** add frontend component/unit tests, API integration tests against disposable dependencies, and E2E coverage for authentication, content, folders, attachments, and search.

9. **Several storage adapters and supporting files are empty placeholders.**  
   The following checked-in files have size zero: `azure-storage.service.ts`, `cloudinary-storage.service.ts`, `local-storage.service.ts`, `s3-storage.service.ts`, `common/opensearch/index.ts`, `authenticated-user.interface.ts`, `folder.entity.ts`, and `docs/concepts/cto-principles.md`.  
   **Recommended direction:** remove unused placeholders or implement them when a real provider abstraction is required. Avoid advertising empty adapters as supported capabilities.

10. **Root README is behind the implementation.**  
    It describes core web/auth/content/search capabilities as upcoming, although the repository now contains the web app and corresponding API/UI flows.  
    **Recommended direction:** refresh README to reflect verified capabilities, setup requirements, current limitations, and actual scripts.

## Changes made in the engineering baseline

- Added this engineering audit report.
- Fixed folder tenant scoping across ID-based controller/service/repository operations.
- Added parent-folder ownership validation for folder creation and moves.
- Scoped folder-tree child queries by authenticated user.
- Updated folder service unit-test expectations for the user-scoped method signatures.
- Added a GitHub Actions quality workflow for install, lint, typecheck, unit tests, and build.

## Existing strengths

- pnpm workspace monorepo with separate `apps/api` and `apps/web`.
- Prisma/PostgreSQL schema models users, hierarchical folders, content blocks, attachments, tags, and refresh tokens.
- API-wide request validation, Helmet, CORS configuration, URI versioning, Swagger, structured logging, metrics, and health endpoints.
- Refresh tokens are hashed before persistence and tracked by JTI.
- Attachment upload validates a file allowlist and size limit before storage; upload failure attempts object cleanup.
- Search queries include a user ID filter in OpenSearch.
- Content and attachment repositories include user-scoped lookups in the inspected paths.

## Recommended implementation sequence

1. **CI completion:** keep schema validation, lint, typecheck, API unit tests with coverage reporting, and build green; add migration checks when real SQL migrations are introduced.
2. **Authorization verification:** extend controller-to-repository integration tests across content, folders, attachments, and tags, including cross-user negative cases.
3. **Browser session hardening:** decide on HttpOnly cookie-based refresh storage and implement CSRF protections appropriate to that design.
4. **Outbox + search worker:** decouple OpenSearch writes from request transactions and prove retry/reconciliation behavior.
5. **Worker foundation:** register real queues/processors and operational controls.
6. **Knowledge-management completeness:** validate trash/restore/permanent-delete, archive, nested folder operations, move, and content lifecycle end-to-end.
7. **AI ingestion:** extraction, normalization, chunking, embeddings, job state, retry/reprocess, then hybrid search and grounded RAG.

## Audit limitations and next checks

- This is a static source review through GitHub; no local runtime, external managed services, secrets, or production environment were accessed.
- CI is the source of truth for the current branch. Do not infer passing checks from earlier local runs or static inspection.
- Folder authorization was traced through controller, service, and repository paths; the original ID-based access gap was fixed by passing the authenticated user ID through those layers.
- The exact state of tags, trash, archive, nested folders, and attachment edge cases needs endpoint/UI/test tracing.
- README should only be rewritten after the implementation inventory is complete, so it does not replace one set of assumptions with another.

## Phase 2 — Backend security and quality remediation

The Phase 2 branch adds the following source-level protections and regression coverage:

- Refresh-token rotation now consumes the previous token with a conditional database update and creates the replacement in the same transaction. Concurrent refresh attempts cannot both consume the same token.
- Refresh and logout verify that the signed token subject matches the owner stored with the refresh-token record. Logout also verifies the stored token hash.
- Registration and login normalize email addresses; duplicate registration races are translated into a conflict response. Invalid login credentials return an unauthorized response.
- Content creation, updates, and moves validate that any assigned folder is active and owned by the authenticated user.
- Folder moves reject self/descendant cycles in the parent hierarchy.
- Attachment uploads validate content ownership before writing to object storage, and the multipart interceptor enforces the configured 100 MB / single-file limit before the service receives the buffer.
- Search queries are trimmed and length-bounded; wildcard operators are escaped. Search remains filtered by authenticated user. The unrestricted authenticated global reindex endpoint was removed because it allowed any signed-in account to trigger work over every user's data.
- A tag module now provides owner-scoped tag CRUD and content-tag assignment/removal. Both the content and tag ownership are checked before an association is written.
- The user service hashes passwords before persistence, and its input DTO now validates and normalizes account data.

Regression tests cover refresh-token replay, content-to-folder ownership, folder hierarchy cycles, attachment pre-upload ownership, search tenant filtering/wildcard escaping, tag ownership, and password hashing.

### Remaining Phase 2 verification

The Phase 2 changes are merged to `main`. PR #6 consolidated the Phase 1/2 fixes, and PR #7 addresses the final folder hierarchy lint/type-safety correction. CI run #21 passed the configured install, Prisma generation, lint, typecheck, unit-test, and build steps. PR #7 adds Prisma schema validation and coverage reporting; those additions must be confirmed by a new CI run before merge. The existing global reindex operation remains an internal service capability only; a future operational reindex workflow must use an explicit privileged/admin boundary or a controlled maintenance job.

The browser token-storage risk, durable search outbox/worker, real queue processors, file-content signature verification, frontend component testing, and broader API integration/E2E coverage remain separate follow-up work. No claim is made that those concerns are solved by this phase.
