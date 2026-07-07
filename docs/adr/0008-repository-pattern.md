# ADR-0008 Repository Pattern

## Status

Accepted

---

## Context

The InformationService was directly interacting with Prisma.

This tightly coupled business logic with persistence logic.

---

## Decision

Introduce an InformationRepository responsible for all database access.

Services communicate only with repositories.

Repositories communicate with Prisma.

---

## Consequences

Positive

- Loose coupling
- Easier testing
- Cleaner responsibilities
- Easier ORM replacement

Negative

- Additional abstraction layer
