# ADR-0003: Use NestJS for the Backend

## Status

Accepted

## Date

2026-06-28

## Context

The backend will grow into multiple domains:

- Authentication
- Users
- Information
- Search
- AI
- Billing

## Decision

Use NestJS.

## Alternatives

Express

Pros

- Minimal

Cons

- Architecture must be built manually.

Fastify

Pros

- High performance

Cons

- Smaller ecosystem.

## Why NestJS

- Dependency Injection
- Modules
- Validation
- Guards
- Interceptors
- Enterprise architecture
- Excellent TypeScript support

## Consequences

Backend development will follow feature-first modular architecture.
