# ADR-0005: Use Prisma ORM

## Status

Accepted

## Date

2026-06-28

## Context

The backend requires:

- Type-safe queries
- Database migrations
- Strong developer experience

## Decision

Use Prisma ORM.

## Alternatives

TypeORM

Pros

- Mature

Cons

- More runtime complexity.

Drizzle

Pros

- Lightweight

Cons

- Smaller ecosystem for our planned architecture.

## Why Prisma

- Type safety
- Excellent migrations
- Great TypeScript integration
- Productive developer experience

## Consequences

Database changes will always be introduced through Prisma migrations.
