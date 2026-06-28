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
