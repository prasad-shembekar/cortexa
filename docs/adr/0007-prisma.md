# ADR-0007: Adopt Prisma ORM

## Status

Accepted

---

## Context

Information OS requires a modern ORM with strong TypeScript support, schema versioning, and reliable migrations.

---

## Decision

Adopt Prisma as the primary ORM.

---

## Reasons

- Excellent TypeScript integration.
- Schema-first approach.
- Reliable migration system.
- Auto-generated type-safe client.
- Great developer experience.
- Strong community support.

---

## Consequences

Positive

- Faster development.
- Type-safe database access.
- Consistent schema evolution.
- Easier onboarding.

Negative

- Team members must learn Prisma.
- Raw SQL is still required for certain advanced queries.

---

## Alternatives Considered

- TypeORM
- Drizzle ORM
- Raw SQL

Prisma was selected because it provides the best balance of developer productivity, maintainability, and type safety for Information OS.
