# ADR-0006

## Title

Use Docker for Local Development Infrastructure

## Status

Accepted

## Context

Information OS depends on infrastructure services such as PostgreSQL.

Manual installation leads to inconsistent developer environments.

## Decision

Use Docker Compose to manage local infrastructure.

## Alternatives

Manual installation.

Pros

Simple initially.

Cons

Different versions.
Environment inconsistencies.
Difficult onboarding.

## Consequences

Every developer starts infrastructure using Docker Compose.

Infrastructure becomes version controlled.
