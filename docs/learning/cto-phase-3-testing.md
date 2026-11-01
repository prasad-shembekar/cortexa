# CTO Learning Track — Phase 3: Testing Foundation

## Outcome

Learn to design a quality strategy for a SaaS product, not just write Jest assertions. By the end of this phase, be able to explain why each test layer exists, what it proves, what it cannot prove, and how it protects releases.

## Learning modules

### 1. Quality strategy and test pyramid
- Unit, integration, API/E2E, component, browser E2E and performance testing.
- Test pyramid versus testing trophy; choosing a balance for a modular monolith.
- Test selection based on risk, change frequency and business criticality.
- Why line coverage is not equivalent to confidence.

### 2. Test architecture
- Arrange–Act–Assert and behavior-driven test naming.
- Test fixtures, factories, builders and deterministic data.
- Dependency injection and test doubles: stub, mock, fake and spy.
- Isolation, cleanup, parallel execution and flaky-test diagnosis.
- Contract tests and testing at module boundaries.

### 3. Database and integration quality
- Why mocked repositories cannot prove SQL behavior.
- Disposable PostgreSQL environments and migration-based setup.
- Transaction boundaries, constraints, uniqueness and foreign keys.
- Test data isolation and cleanup strategies.
- Testing tenant isolation with multiple users.

### 4. API and browser testing
- HTTP contract assertions, status codes, validation and error envelopes.
- Authentication, authorization and negative-path testing.
- Supertest with a minimal Nest application.
- Component behavior, accessibility and keyboard interactions.
- Browser journeys and stable selectors.

### 5. CI/CD and release confidence
- Pull-request quality gates and required checks.
- Fast feedback versus exhaustive validation.
- Test reports, coverage artifacts and failure triage.
- Parallel jobs, caching and pipeline cost.
- Branch protection and release gates.

### 6. CTO-level quality decisions
For every proposed test layer, explain:
- What risk does it reduce?
- What evidence does it produce?
- What is its execution and maintenance cost?
- What should be mocked, and why?
- What must use a real dependency?
- What failures should block a release?
- What is the smallest effective quality gate for this product stage?

## Practical exercises in Information OS

- Replace placeholder E2E coverage with real HTTP-level health contract tests.
- Add integration tests against a disposable PostgreSQL database after validating the migration strategy.
- Add authorization regression tests for cross-user content, folders, tags and attachments.
- Establish frontend component testing without weakening TypeScript or accessibility checks.
- Build browser journeys for registration, login, content creation, folder movement, attachments and search.
- Establish a coverage baseline and justify any thresholds.
- Split CI into meaningful quality jobs and retain actionable reports.

## Interview and design-review questions

1. What does a unit test prove that an integration test does not?
2. Why can 100% line coverage still hide serious defects?
3. When should a test use a real database?
4. How do you test tenant isolation?
5. How do you prevent flaky E2E tests?
6. What belongs in a pull-request gate versus a nightly pipeline?
7. How would you reduce a 30-minute CI pipeline without losing confidence?
8. How should test data be isolated in parallel CI jobs?
9. Which failures should block production deployment?
10. How do you measure the effectiveness and cost of a testing strategy?

## Completion evidence

- A documented test strategy matched to the actual repository.
- Reliable API unit and HTTP E2E coverage.
- A reproducible database integration test environment.
- Frontend component and browser test strategy with executable CI coverage.
- Green CI with transparent reports.
- The learner can defend test-layer choices and release gates in an architecture review.
