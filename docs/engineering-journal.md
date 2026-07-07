# Engineering Journal

## 2026-06-28

### Sprint 0

Completed

- Next.js setup
- Monorepo initialization
- Git configuration

Problems

- pnpm v11 build approval issue

Root Cause

- Supply-chain build policy in pnpm v11

Solution

- Switched to pnpm v10
- Recreated the frontend

Lessons Learned

- Pin development tools.
- Validate every setup step.
- Build on a stable foundation.

---

### Sprint 1

Completed

- NestJS setup
- Global ValidationPipe
- CORS configuration
- Health endpoint

Lessons Learned

- ValidationPipe requires class-validator and class-transformer.
- API versioning and global prefixes should be configured from the beginning.
- Feature-first architecture scales better than file-type architecture.

## Docker

### Learned

- Infrastructure should exist before application logic.
- Environment variables separate configuration from code.
- Named Docker volumes preserve database data.
- Containers make development environments reproducible.

### Production Notes

The application should not depend on machine-specific configuration.

# 2026-06-28

## Sprint 1

### Goal

Build production infrastructure.

---

## Learned

### Docker

Docker packages applications and their dependencies into containers.

Benefits

- Reproducible environments
- Easy onboarding
- Infrastructure as Code

---

### Images

Blueprint used to create containers.

Example

postgres:17

---

### Containers

Running instance of an image.

Example

information-os-postgres

---

### Volumes

Persistent storage for containers.

Even if the PostgreSQL container is removed, data survives inside the Docker volume.

---

### Networks

Docker creates an isolated network where containers communicate securely.

---

### PostgreSQL

Running inside Docker rather than installed directly on Windows.

Benefits

- Clean machine
- Easy upgrades
- Easy replacement
- Same environment for everyone

---

## Problems

Docker daemon was not running.

---

## Root Cause

Docker Desktop was not started.

---

## Solution

Started Docker Desktop and reran Docker Compose.

---

## Production Notes

Infrastructure should exist before application logic.

## Sprint 1 — Infrastructure Milestone

### Objective

Create a reproducible development environment using Docker and PostgreSQL.

### Achievements

- Installed and configured Docker Desktop.
- Started PostgreSQL using Docker Compose.
- Created a persistent Docker volume.
- Created an isolated Docker network.
- Verified database startup using Docker logs.

### Problems Encountered

#### Docker daemon not running

**Root Cause**

Docker Desktop was not started.

**Resolution**

Started Docker Desktop and reran Docker Compose.

---

### Lessons Learned

- Containers are disposable.
- Volumes store persistent data.
- Images are immutable blueprints.
- Docker Compose manages infrastructure declaratively.
- Infrastructure should be version-controlled.
- Development and production environments should remain consistent.

### Production Notes

Never install project dependencies such as PostgreSQL directly on the host machine when Docker can provide a reproducible environment.

## Sprint 1 — Prisma Migration

### Objective

Create the first database schema using Prisma Migrate.

### Achievements

- Installed Prisma 7.
- Configured Prisma with a shared root `.env`.
- Created the first domain model (`Information`).
- Validated the schema.
- Generated and applied the initial migration.
- Synchronized the PostgreSQL database with the schema.

### Lessons Learned

- `schema.prisma` is the source of truth for the database structure.
- Prisma 7 stores connection configuration in `prisma.config.ts`.
- Database migrations are version-controlled and should always be committed to Git.

## Sprint 1 — Prisma Integration

### Objective

Introduce Prisma as the ORM layer for Information OS.

### Completed

- Installed Prisma 7.
- Configured Prisma using a shared root .env.
- Understood the Prisma 7 configuration model.
- Created the first domain model (Information).
- Generated and applied the initial migration.
- Inspected the generated SQL.

### Key Learnings

- Prisma is a SQL generator, not a database.
- schema.prisma defines the database structure.
- prisma.config.ts defines Prisma configuration.
- Migration files represent database version history.
- PostgreSQL and Prisma each own different responsibilities.

### Production Notes

- Never modify production databases manually.
- Always review generated migration SQL.
- Commit every migration to Git.
- Use migrate deploy in production environments.

## Sprint 1 Retrospective

### Wins

- Successfully configured Docker and PostgreSQL.
- Learned Prisma 7 architecture.
- Integrated Prisma with NestJS.
- Implemented the first database migration.
- Exposed API documentation through Swagger.
- Created a production-style health endpoint.

### Challenges

- Prisma 7 configuration differs significantly from Prisma 6.
- The PostgreSQL driver adapter is now required.
- Environment configuration must be shared between Prisma and NestJS.

### Lessons Learned

- Modern backend systems consist of multiple layers:
  Application → ORM → Driver Adapter → Database.
- Database schema changes should always be version-controlled through migrations.
- A singleton PrismaService is the preferred integration pattern in NestJS.

# Engineering Journal

## Sprint 2 - Information Module

### Objective

Build the first production-ready backend module for Information OS using NestJS, Prisma and PostgreSQL.

---

## Features Implemented

- Information CRUD APIs
- DTO validation using class-validator
- Global ValidationPipe
- Prisma ORM integration
- PostgreSQL persistence
- Swagger API documentation
- Pagination (page, limit)
- Search across title, description and content
- Filtering by type and status
- Dynamic sorting
- 404 error handling using NestJS exceptions

---

## Technical Learnings

### NestJS

- Thin Controller, Fat Service architecture
- DTO-driven request validation
- Global ValidationPipe
- Exception handling with NotFoundException
- Modular application structure

### Prisma

- Prisma Client generation
- PrismaService as a global provider
- Dynamic `where` clause construction
- Pagination using `skip` and `take`
- Sorting using `orderBy`
- Filtering using Prisma query objects
- Concurrent database operations using `Promise.all()`

### PostgreSQL

- Database migrations
- Schema-first development
- Prisma migration workflow

---

## Challenges Faced

- Prisma 7 adapter configuration
- Prisma client generation
- Docker PostgreSQL setup
- Nested Git repository issue
- Prisma migration configuration

---

## Outcome

Sprint 2 completed with a production-ready Information module implementing CRUD, pagination, search, filtering and sorting.

# CTO Engineering Learnings - Sprint 2

These are the engineering principles learned while building Sprint 2.

---

## Lesson 1 — APIs are Products

An API is not just a backend endpoint.

The frontend is a consumer of the API.

Every endpoint should be predictable, consistent and easy to understand.

---

## Lesson 2 — Design Before Coding

Before writing code, answer three questions:

- What happens when everything succeeds?
- What happens if the resource doesn't exist?
- What happens if the client sends invalid data?

The API contract should be designed before implementation.

---

## Lesson 3 — Thin Controllers, Fat Services

Controllers should only:

- Receive requests
- Validate input
- Delegate to services

Business logic belongs inside services.

---

## Lesson 4 — DTOs Define Contracts

DTOs are not only validation classes.

They define the public contract between client and server.

Every request entering the application should pass through a DTO.

---

## Lesson 5 — Never Return Ambiguous Responses

Returning `null` leaves the client guessing.

Return meaningful HTTP status codes.

Example:

- 200 → Success
- 201 → Created
- 404 → Not Found
- 400 → Bad Request

---

## Lesson 6 — Design for Growth

Instead of creating many endpoints,

```text
GET /information/latest
GET /information/search
GET /information/filter
```

Design one flexible endpoint.

```text
GET /information?page=1&limit=10&search=nestjs&type=NOTE
```

Good API design reduces future complexity.

---

## Lesson 7 — Query DTO Pattern

Passing many parameters eventually becomes difficult to maintain.

Instead of:

```text
findAll(page, limit, search, type, status)
```

Use:

```text
findAll(queryDto)
```

This keeps APIs scalable.

---

## Lesson 8 — Progressive Query Building

Instead of large nested conditions,

build database queries incrementally.

```text
where = {}

↓

Add Search

↓

Add Type

↓

Add Status

↓

Execute
```

This keeps complex filters readable.

---

## Lesson 9 — Reuse Business Logic

Avoid duplicating validation logic.

Example:

```text
Update

↓

findOne()

↓

Update
```

The same 404 logic is reused across multiple operations.

---

## Lesson 10 — Readability Before Optimization

Readable code is usually more valuable than micro-optimizations.

Optimize only when measurement proves it is necessary.

Avoid premature optimization.

---

## Lesson 11 — Product Thinking

Architecture decisions should begin with product requirements.

Database implementation is a consequence of product design, not the starting point.

---

## Lesson 12 — Pagination is a Product Feature

Returning all records is not scalable.

Every list endpoint should eventually support:

- Pagination
- Search
- Sorting
- Filtering

---

## Lesson 13 — Single Source of Truth

Business rules should exist only once.

The same `where` object should be reused for:

- findMany()
- count()

This prevents inconsistent behaviour.

---

## Lesson 14 — Concurrent Independent Operations

Independent database queries should execute concurrently.

```ts
Promise.all([
  prisma.findMany(...),
  prisma.count(...)
])
```

Improves performance while keeping code simple.

---

## Lesson 15 — Build the Simplest Thing That Works

Features should solve today's problem while allowing tomorrow's evolution.

Example:

Sprint 2 uses hard delete.

A recycle bin can be introduced later without redesigning the architecture.

---

## Lesson 16 — Documentation is Engineering

Documentation is not an afterthought.

Architecture decisions, learnings and implementation details should evolve alongside the codebase.

Future engineers should understand not only **what** was built, but **why** it was built.

## Lesson 17

Notice something.
Our controller contains almost zero business logic.

Controllers should answer only three questions:

Which endpoint?
What input?
Which service method?

That's it.

All decisions belong in the service layer.

# CTO Lesson

A Controller should be able to disappear tomorrow.

A Service should survive.

A Repository should change tomorrow.

That's loose coupling.

# CTO Lesson

Every Layer Should Know Only One Layer Below It

Like this

Controller
knows
↓

Service

---

Service
knows
↓

Repository

---

Repository
knows
↓

Prisma

---

Prisma
knows
↓

PostgreSQL

Nobody skips a layer.
