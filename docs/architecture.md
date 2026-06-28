# System Architecture

## High-Level Architecture

Client (Next.js)
│
▼
REST API (NestJS)
│
▼
Prisma ORM
│
▼
PostgreSQL

Future Components

- Redis
- Object Storage
- Queue Workers
- AI Services
- Monitoring

## Monorepo Structure

apps/
web
api

packages/
ui
shared
types
config

docs/
docker/

## Backend Philosophy

Feature-first architecture.

Each feature owns its:

- Controller
- Service
- DTOs
- Entities
- Tests

Shared logic belongs in common/.

## Frontend Philosophy

- Server Components where appropriate.
- Client Components only when necessary.
- API-first development.

Browser
│
Next.js
│
REST API
│
NestJS
│
Prisma Service
│
Prisma Client
│
PostgreSQL Driver Adapter
│
PostgreSQL
│
Docker
