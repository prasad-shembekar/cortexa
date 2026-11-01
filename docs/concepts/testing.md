# Testing Strategy

## Purpose

Information OS uses automated tests as a release safety system. Tests verify observable behavior, data integrity, authorization boundaries, and failure handling—not merely line execution.

## Test layers

| Layer | Scope | Dependencies | Current evidence |
|---|---|---|---|
| Unit | One function, service, or domain rule | Mocked collaborators | API Jest suite |
| Integration | Real interaction between modules and PostgreSQL | Disposable PostgreSQL and checked-in migrations | Repository integration suite |
| API/E2E | HTTP contract, controller behavior and status codes | Isolated Nest test application and Supertest | Health endpoint HTTP suite |
| Component | React behavior in a DOM test environment | DOM runner and Testing Library | Not yet configured |
| Browser smoke | Rendered pages, navigation, form semantics and basic user interaction | Chromium and running web app | Login/register smoke journey |
| Full browser E2E | Authenticated end-to-end workflows across API, DB and browser | Browser, API, PostgreSQL and external dependency strategy | Deferred until test environment can safely provision the full stack |
| Performance | Latency, throughput and resource behavior under load | Controlled test environment | Not configured |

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

## PostgreSQL integration environment

The integration job starts an ephemeral PostgreSQL 17 service, applies every checked-in migration in lexical order with `ON_ERROR_STOP`, generates Prisma Client, and runs repository tests against the real database.

The integration suite covers:
- Cross-user content read denial.
- Cross-user content move denial and persisted-state verification.
- Attempts to create content in another user's folder.
- Attempts to create a folder beneath another user's folder.
- Database-enforced unique user email constraint.

These tests validate repository authorization checks and actual database behavior. They do not claim PostgreSQL row-level security is configured; tenant isolation is enforced by application repository predicates in this architecture.

## Browser smoke scope

The Chromium smoke journey checks:
- Login page renders its labeled fields and submit action.
- Login fields are required.
- Registration navigation works.
- Registration fields render and password minimum length is enforced.
- Navigation back to login works.

This is a browser-level UI smoke test, not a full authenticated product journey. It does not submit credentials or claim the API/database are wired into the browser test environment.

## Coverage

Coverage is a diagnostic signal, not the definition of quality. Prioritize critical business and security paths, including:
- Authentication and refresh-token replay prevention.
- User/tenant ownership boundaries.
- Content, folder, tag and attachment lifecycle.
- Validation and error contracts.
- Search isolation and indexing failure behavior.

Coverage thresholds should be introduced after measuring a reproducible baseline. Thresholds must not encourage meaningless tests or exclude critical code from collection. CI retains the API coverage directory as an artifact.

## CI quality gates

The pull-request workflow runs three independent jobs:
1. **Quality:** frozen-lockfile install, Prisma generation/schema validation, lint, typecheck, API unit tests/coverage, API HTTP E2E and production build.
2. **PostgreSQL integration:** disposable PostgreSQL 17, checked-in migration application and real repository integration tests.
3. **Browser smoke:** pinned Playwright runtime, Chromium install, Next.js dev server and login/register UI smoke journey.

The browser smoke job is deliberately scoped to public auth screens. A full browser test with real authentication and content workflows requires deterministic API configuration, isolated secrets, storage/search dependency strategy and cleanup; that is a separate quality boundary, not something to fake with mocked browser responses.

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

For PostgreSQL integration, start an isolated PostgreSQL database, apply all migrations in order, then run:

```bash
pnpm --filter api test:integration
```

The browser smoke suite is executed in CI with a pinned Playwright runtime and Chromium.

## Current limitations

- Frontend component tests using a DOM test runner are not yet configured. Browser smoke covers rendered UI contracts but is not a substitute for component-level tests.
- Full authenticated browser journeys are not yet configured.
- Performance/load tests are not configured.
- API HTTP E2E currently isolates the HealthModule and mocks HealthService. It does not boot the full AppModule or real external dependencies.

## Definition of done for a feature

A feature is not complete until its acceptance criteria, authorization behavior, failure modes, relevant automated tests, documentation, lint, typecheck, and build have been reviewed. CI results are the source of truth for the branch.
