# Architecture Decision Records-0001: Use a Monorepo

## Status

Accepted

## Date

2026-06-28

## Context

Information OS consists of multiple applications and shared packages.

Expected applications include:

- Web
- API
- Admin (future)

Shared packages include:

- UI Components
- Shared Types
- Shared Utilities
- Configuration

## Decision

Use a pnpm workspace monorepo.

Structure:

apps/
packages/
docs/
docker/

## Alternatives Considered

### Multiple repositories

Pros

- Independent deployments

Cons

- Code duplication
- Version management
- Difficult sharing

### Monorepo

Pros

- Shared code
- Unified tooling
- Easier refactoring
- Single dependency management

Cons

- Larger repository

## Consequences

The project will use a feature-oriented monorepo with shared packages and centralized tooling.
