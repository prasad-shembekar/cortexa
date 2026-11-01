# Testing Strategy

## Purpose

Information OS uses automated tests as a release safety system. Tests must verify observable behavior, data integrity, authorization boundaries, and failure handling—not merely execute lines of code.

## Test layers

| Layer | Scope | Dependencies | Primary owner |
|---|---|---|---|
| Unit | One function, service, or domain rule | Mocked collaborators | Feature author |
| Integration | Real interaction between modules and PostgreSQL | Disposable PostgreSQL and migrations | Feature author |
| API/E2E | HTTP contract, middleware, validation, guards and response behavior | Nest test application; real dependencies only when required | Feature author |
| Component | User-visible React behavior and accessibility | DOM test environment | Frontend author |
| Browser E2E | Critical user journeys across the deployed-like application | Browser plus test API/database | Feature author |
| Performance | Latency, throughput and resource behavior under load | Controlled test environment | Engineering |

## Test design principles

- Follow Arrange–Act–Assert.
- Test behavior and public contracts rather than private implementation details.
- Keep tests deterministic, isolated and independently runnable.
- Use real PostgreSQL for database integration tests; do not mistake mocked Prisma tests for database integration tests.
- Use mocks at external boundaries in unit tests.
- Include positive, negative, boundary, authorization and failure-path cases.
- Use stable fixtures and explicit cleanup.
- Never use production credentials or production data in tests.
- Avoid tests that pass only because another test ran first.

## Coverage

Coverage is a diagnostic signal, not the definition of quality. Prioritize critical business and security paths, including:

- Authentication and refresh-token replay prevention.
- User/tenant ownership boundaries.
- Content, folder, tag and attachment lifecycle.
- Validation and error contracts.
- Search isolation and indexing failure behavior.

Coverage thresholds should be introduced after measuring a reproducible baseline. Thresholds must not encourage meaningless tests or exclude critical code from collection.

## CI quality gates

The pull-request workflow must verify:

1. Frozen-lockfile dependency installation.
2. Prisma client generation and schema validation.
3. Lint and formatting rules.
4. TypeScript checks.
5. API unit tests and coverage report.
6. API E2E tests.
7. Production builds.

Database integration and browser E2E jobs must be added with their required disposable services and deterministic test data. They must not be represented as covered until they actually execute in CI.

## Local commands

From the repository root:

```bash
pnpm install --frozen-lockfile
pnpm --filter api prisma:generate
pnpm lint
pnpm typecheck
pnpm --filter api test
pnpm --filter api test:cov
pnpm --filter api test:e2e
pnpm build
```

## Current implementation baseline

- API unit tests use Jest and ts-jest.
- API E2E tests use Jest and Supertest.
- The API E2E suite is intentionally isolated from external infrastructure unless a test explicitly requires it.
- Frontend component testing, real PostgreSQL integration tests, and browser E2E are not yet configured.
- The current CI workflow must report only the layers it actually runs.

## Definition of done for a feature

A feature is not complete until its acceptance criteria, authorization behavior, failure modes, relevant automated tests, documentation, lint, typecheck, and build have been reviewed. CI results are the source of truth for the branch.
