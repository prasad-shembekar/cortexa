# ADR-0004: Use PostgreSQL

## Status

Accepted

## Date

2026-06-28

## Context

Information OS requires:

* Transactions
* Relational data
* Search
* JSON storage
* Future AI capabilities

## Decision

Use PostgreSQL.

## Alternatives

MongoDB

Pros

* Flexible documents

Cons

* Weaker relational modeling.

## Why PostgreSQL

* ACID
* JSONB
* Full-text search
* Mature ecosystem
* Extensions
* Future vectors support

## Consequences

Database schema will be managed through Prisma migrations.
