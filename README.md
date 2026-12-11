# Cortexa - AI-Native Knowledge Management & Hybrid Retrieval System.

[![DOI](https://zenodo.org)](https://doi.org/10.5281/zenodo.25104417)

> An AI-native personal knowledge platform for capturing, organizing, understanding, connecting, searching and acting on information.

Cortexa is a pnpm monorepo with a Next.js web application and a NestJS modular-monolith API. Its product lifecycle is **Capture → Organize → Process → Understand → Connect → Retrieve → Collaborate → Automate**.

## Product status

Cortexa is being developed as a complete SaaS product, not as an MVP-only application. It is **not yet production-deployed or production-ready**. The current branch adds organization/workspace foundations, content history and notifications; full tenant-scoped resource access, billing, integrations and production deployment remain in progress.

## Implemented foundations

- Next.js App Router web application and NestJS API.
- PostgreSQL persistence through Prisma with checked-in SQL migrations.
- JWT authentication and refresh-token persistence.
- Content, blocks, folders, tags and attachment APIs.
- Cloudflare R2 / S3-compatible object storage adapter.
- Document extraction, chunking and asynchronous processing foundations.
- OpenSearch lexical indexing and search outbox.
- Embedding provider abstraction, pgvector storage/retrieval and hybrid search.
- Authenticated RAG knowledge assistant with source citations and prompt-injection defenses.
- Search and Knowledge Assistant frontend experiences.
- CI quality checks, PostgreSQL integration, browser smoke and accessibility checks.
- CodeQL analysis and dependency audit workflows.

## SaaS work in progress

- Organizations, workspaces, membership roles and invitations.
- Content version snapshots and restore.
- Owner-scoped comments/discussion and notification inbox.
- Explicit workspace ownership and tenant authorization across all resources.
- Team collaboration, billing, entitlements, usage metering and integrations.
- Document previews, OCR provider integration, knowledge graph, AI memory and agents.

Organization membership does not grant access to another user's existing personal content. Shared content must remain disabled until workspace scoping is enforced across APIs, files, search, vectors and background jobs.

## Architecture

### High-level conceptual architecture

![Cortexa architecture overview](docs/cortexa-architecture.svg)

The diagram illustrates the intended layered architecture and data flow. Some components represent planned or evolving capabilities; refer to the implemented foundations and technology stack below for the current implementation status.

### Current implementation architecture

```text
Next.js Web
    │
    ▼
NestJS Modular Monolith
    │
    ├── PostgreSQL / Prisma  ── Transactional source of truth
    ├── OpenSearch           ── Lexical search index
    ├── pgvector             ── Semantic retrieval
    ├── Cloudflare R2        ── Object storage
    └── Redis / BullMQ       ── Background processing
                                  │
                                  ▼
                           Document / Embedding workers

AI knowledge layer: embeddings, hybrid retrieval, RAG and citations.
Planned expansion: knowledge graph, AI memory, agents and automation.
```

## Technology stack

| Area | Technology |
|---|---|
| Web | Next.js, React, TypeScript, Tailwind CSS |
| API | NestJS, TypeScript, REST |
| Data | PostgreSQL, Prisma |
| Search | OpenSearch |
| Vector retrieval | pgvector |
| Object storage | Cloudflare R2 / S3-compatible API |
| Jobs | Redis, BullMQ |
| Workspace | pnpm |
| Quality | ESLint, Prettier, Jest, TypeScript, Playwright, axe |
| CI / Security | GitHub Actions, CodeQL, dependency audit |

## Repository layout

```text
cortexa/
├── apps/
│   ├── api/       # NestJS API, workers, Prisma schema and migrations
│   └── web/       # Next.js application
├── docker/        # Local infrastructure definitions
├── docs/          # Product, architecture, ADRs and runbooks
├── .github/       # CI and security workflows
├── package.json
└── pnpm-workspace.yaml
```

## Local development

### Requirements

- Node.js 22+
- pnpm 10.34.4
- Docker
- Configured service credentials for the integrations you intend to run

### Install

```bash
pnpm install
```

### Configure environment

Use the checked-in example environment files for variable names. Supply local credentials for PostgreSQL, Redis, OpenSearch, R2 and AI providers as needed. Never commit real secrets.

### Start local infrastructure

```bash
docker compose --env-file .env -f docker/docker-compose.yml up -d
```

### Generate Prisma client and run applications

```bash
pnpm --filter api prisma:generate
pnpm dev:api
pnpm dev:web
pnpm dev:worker
```

### Run quality checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm --filter api test:e2e
pnpm --filter api test:integration
```

Integration and E2E suites require their external dependencies and test environment variables.

## Engineering workflow

- Read [CONTRIBUTING.md](CONTRIBUTING.md).
- Use feature branches and open PRs against `main`.
- Deliver cohesive, complete feature groups rather than placeholder endpoints.
- Add regression tests, especially for authorization and tenant boundaries.
- Keep API contracts, ADRs and [the product roadmap](docs/roadmap.md) current.
- A passing CI run is necessary but does not prove production deployment readiness.

## Delivery plan

1. **PR #36 — Complete SaaS Platform:** organizations, tenant-aware workspaces, collaboration, document intelligence, AI knowledge features, notifications, billing and platform capabilities.
2. **Next PR — Production Deployment & Enterprise Readiness:** cloud deployment, security, backups, observability, recovery, performance and release verification.

See [docs/roadmap.md](docs/roadmap.md) for the complete scope and acceptance criteria.

## Architecture & Evaluation Specification
[![DOI](https://zenodo.org)](https://doi.org/10.5281/zenodo.25104417)

A formal technical note documenting Cortexa's transactional outbox indexing, `pgvector` + OpenSearch Reciprocal Rank Fusion (`k=60`), workspace isolation audit, architectural invariants, and retrieval benchmark protocol is archived on Zenodo:  
**Shembekar, P. M.** (2026). *Cortexa: Architecture Specification, Tenant Isolation Audit, and Hybrid Retrieval Evaluation Framework* (v1.0.0). Zenodo. https://doi.org/10.5281/zenodo.25104417
