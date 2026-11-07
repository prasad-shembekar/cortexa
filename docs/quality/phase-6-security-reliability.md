# Phase 6 — Production Security & Reliability

## Objective

Establish verifiable security and reliability controls before adding semantic retrieval or deploying a customer-facing SaaS.

## Changes in this branch

- Fix the axe/Playwright harness to create an explicit browser context before creating a page.
- Keep accessibility smoke checks in the main CI workflow.
- Upgrade CodeQL actions to v4.
- Run CodeQL analysis without SARIF upload while repository code scanning is disabled. This is a temporary compatibility mode: analysis executes, but findings are not published to the GitHub Security tab.
- Restore weekly Dependabot checks for the pnpm workspace and GitHub Actions.

## Known blockers — do not mark Phase 6 complete

### Dependency vulnerabilities

The audit on the previous security PR reported 48 advisories (5 critical, 18 high, 21 moderate, 4 low). Examples include Next.js, sharp, body-parser, multer, joi, and transitive packages.

The lockfile currently resolves Next.js 15.5.19. The audit output identifies patched releases newer than the versions currently locked. A correct remediation requires running the repository's pinned pnpm version to update the dependency graph and lockfile, then validating install, Prisma generation, lint, typecheck, unit tests, API E2E, PostgreSQL integration, browser smoke, accessibility, and production build.

Do not manually edit package resolution hashes or suppress audit findings. Do not use broad overrides unless compatibility and test results justify them.

### GitHub repository settings

Code scanning is disabled for this repository. An administrator must enable code scanning / upload support in repository settings before CodeQL SARIF results can be published. Secret scanning, push protection, dependency graph and branch protection are also repository-level controls where supported by the plan.

### Remaining production controls

The following require implementation and verification before Phase 6 acceptance:
- Review and harden browser token/session storage and implement appropriate CSRF protection.
- Verify security headers, CORS policy, throttling and request-size limits against production configuration.
- Verify upload content signatures and safe file handling, not only filename/MIME allowlists.
- Implement durable queue publication (transactional outbox), idempotency, retry/dead-letter behavior and reconciliation.
- Add authorization regression coverage across content, folders, attachments, chunks, search and worker paths.
- Add operational runbooks, audit-event policy, backup/restore validation and production observability checks.

## Acceptance gates

Phase 6 is complete only when:
1. Critical and high dependency advisories are remediated or each exception is explicitly risk-accepted with owner, rationale and expiry.
2. CodeQL analysis completes and findings are reviewable (GitHub code scanning or retained SARIF artifact).
3. Accessibility harness and the exercised application routes pass; manual keyboard and screen-reader review is documented.
4. Authentication, authorization, uploads, queues and tenant boundaries have automated regression coverage.
5. The full CI matrix passes on the final PR head.
6. Operational and security documentation is reviewed.

A green workflow alone is not a production security certification.


## Dependency audit follow-up — 2026-11-02

The latest PR security run installed the workspace successfully but `pnpm audit --audit-level high` still failed with 25 advisories (8 high, 13 moderate, 4 low). The package manifests already request patched releases for Next.js, Multer, and Joi and include targeted overrides, but the frozen lockfile still resolves vulnerable transitive versions including PostCSS, deepmerge-ts, mysql2, and Multer. The dependency-lock-refresh workflow must regenerate `pnpm-lock.yaml` from these manifests, verify a frozen install, and trigger the full CI and security workflows. Phase 6 must remain blocked until the refreshed lockfile produces zero high/critical advisories and all validation passes.


## Status reconciliation — 2026-11-07

The repository now includes several controls that were previously listed as outstanding:

- Browser access tokens are held in memory; refresh tokens are issued in HttpOnly cookies.
- Refresh, logout, and login endpoints enforce the configured same-origin allowlist.
- Helmet security headers, CORS allowlisting, global throttling, and upload size limits are configured.
- Upload validation checks file signatures/content for the supported MIME types before storage.
- Document processing and search synchronization use durable PostgreSQL outboxes with idempotent workers, retries, dead-letter states, and replay/audit support.
- Search and document processing workers resolve ownership from PostgreSQL before acting on records.

These controls reduce the open implementation gap, but they do not close Phase 6 acceptance. The lock-refresh workflow and high/critical dependency audit passed on the preceding PR head; both must pass again on the final PR head. CodeQL findings are reviewable through the retained SARIF artifact. The initial SARIF identified two DOCX entity-decoding findings; this PR changes the decoder to a single pass and preserves angle-bracket entities as text. The final SARIF must be reviewed after the updated scan. Tenant-authorization regression tests, browser/manual accessibility review, backup/restore evidence, and production configuration verification also remain required. Do not mark Phase 6 complete based on implementation presence alone.
