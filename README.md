# Information OS

> An AI-native personal knowledge management platform for capturing, organizing, searching, and connecting information.

Information OS is a pnpm monorepo with a Next.js web application and a NestJS API. Its long-term product flow is **Capture → Normalize → Understand → Connect → Retrieve → Reason → Act**. The current engineering focus is making the core knowledge-management foundation secure, reliable, and testable before expanding AI ingestion and retrieval.

## Repository status

This repository is under active development. The presence of an integration or dependency does not imply that every production workflow is complete. In particular, background processing, semantic retrieval, and the full AI/RAG pipeline remain planned work.

### Implemented foundations

- Next.js web application and NestJS API in a pnpm workspace.
- PostgreSQL persistence through Prisma.
- Authentication with JWT access tokens and refresh-token persistence.
- Content and folder management APIs.
- Attachment upload/storage integration with asynchronous document extraction and processing status.
- OpenSearch-backed lexical search.
- Redis and BullMQ background document-processing worker.
- API validation, Swagger documentation, structured logging, health endpoints, and metrics.
- GitHub Actions quality workflow for install, lint, typecheck, unit tests, and build.

### Known engineering follow-ups

- Validate the Prisma schema in CI and publish API test coverage as part of the quality workflow.
- Evaluate safer browser session/token storage and associated CSRF/XSS controls.
- Introduce durable asynchronous indexing (for example, an outbox and idempotent worker) so database writes do not depend on synchronous search indexing.
- Implement and verify real queue processors, retries, and operational controls.
- Expand integration, end-to-end, frontend, and authorization regression coverage; current CI reports API unit-test coverage but does not yet run frontend component or E2E suites.
- Add document extraction, chunking, embeddings, hybrid retrieval, and grounded RAG in later product phases.

See [the engineering audit](docs/engineering-audit.md) for the evidence-based baseline and prioritized follow-ups.

## Architecture

```text
Next.js Web
    │
    ▼
NestJS Controllers
    │
    ▼
Application Services
    │
    ├── Prisma ───────── PostgreSQL
    ├── Search Service ─ OpenSearch
    ├── Object Storage ─ Cloudflare R2 / S3-compatible storage
    └── Queue Infrastructure ─ Redis / BullMQ
```

The initial architecture is a modular monolith. New infrastructure should be introduced only when a concrete product or reliability requirement justifies it.

## Tech stack

| Area | Technology |
| --- | --- |
| Web | Next.js, React, TypeScript, Tailwind CSS |
| API | NestJS, TypeScript |
| Data | PostgreSQL, Prisma |
| Search | OpenSearch |
| Object storage | Cloudflare R2 / S3-compatible API |
| Jobs | Redis, BullMQ |
| Workspace | pnpm |
| Quality | ESLint, Prettier, Jest, TypeScript |
| CI | GitHub Actions |

## Repository layout

```text
information-os/
├── apps/
│   ├── api/       # NestJS API and worker entry point
│   └── web/       # Next.js application
├── docs/          # Engineering and product documentation
├── docker/        # Local infrastructure definitions
├── .github/       # CI and contribution templates
├── package.json
└── pnpm-workspace.yaml
```

## Getting started

### Requirements

- Node.js 22 or newer
- pnpm 10.34.4
- Docker (for local infrastructure, if using the supplied Compose setup)
- Configured environment variables for the services you intend to run

### Install

```bash
pnpm install
```

### Configure environment

Use the example environment files in the repository as the source of required variable names. Supply your own local credentials and service endpoints; never commit real secrets.

### Run applications

```bash
pnpm dev:api
pnpm dev:web
```

The API and web app have separate development commands. Check their app configuration for the configured ports and URLs rather than assuming a shared port.

### Run quality checks

Generate the Prisma client before running API checks when required:

```bash
pnpm --filter api prisma:generate
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Formatting can be checked with:

```bash
pnpm format:check
```

The API also defines an E2E test command:

```bash
pnpm --filter api test:e2e
```

E2E tests may require configured external dependencies and environment variables; the standard CI workflow currently runs the unit-test command, not the E2E suite.

## Engineering workflow

- Read [CONTRIBUTING.md](CONTRIBUTING.md) before making changes.
- Keep changes focused on one complete phase or coherent engineering outcome.
- Add or update regression tests for behavior changes, especially authorization boundaries.
- Do not commit secrets, generated credentials, or local environment files.
- Open a pull request against `main`; do not push directly to `main`.
- A phase is ready for review only when its scope is complete, the diff is reviewed, and required CI checks pass.

## Product direction

1. Secure and complete core knowledge-management workflows.
2. Build reliable ingestion and background processing.
3. Add semantic and hybrid discovery.
4. Deliver grounded RAG with source citations and permission-aware retrieval.
5. Harden deployment, observability, recovery, and operations.
6. Expand collaboration, integrations, and agentic actions after the foundation is reliable.

## License

This repository is currently marked private and unlicensed. Do not assume permission to redistribute or reuse its code.
