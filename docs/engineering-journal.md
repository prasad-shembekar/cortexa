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
