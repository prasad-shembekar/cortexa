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

# Information OS - Engineering Handoff Context

Version: 1.0

---

# Purpose

This document is the engineering context for Information OS.

Any AI assistant continuing development must read this document before writing any code.

Do not redesign architecture unless there is a strong engineering reason.

This document is the current source of truth.

---

# Vision

Information OS is not a CRUD application.

The long-term vision is to build an AI-native personal and enterprise knowledge operating system.

Think of it as:

Personal Knowledge Management

- AI Memory
- Knowledge Graph
- Semantic Search
- Automation
- Team Collaboration
- AI Agents

Eventually becoming an intelligent operating system for knowledge workers.

The product should be designed from day one so future features integrate naturally.

---

# Long-Term Company Vision

The company is not building "notes".

The company is building infrastructure for human knowledge.

Possible evolution:

Phase 1

- Personal notes
- Articles
- Bookmarks
- Links
- AI summaries

Phase 2

- Semantic search
- AI chat with knowledge
- Automatic tagging
- AI categorization
- Knowledge graph

Phase 3

- Team workspaces
- Shared knowledge
- Permissions
- Organizations
- Audit logs

Phase 4

- AI agents
- Research assistant
- Coding assistant
- Personal memory assistant
- Workflow automation

Phase 5

- Public API
- Plugin ecosystem
- Marketplace
- Enterprise platform

The architecture should always consider these future directions.

---

# Engineering Philosophy

The project prioritizes:

Maintainability
Scalability
Readability
Testability
Documentation
Domain-first architecture

Never optimize only for today's requirements.

Avoid overengineering.

Design for approximately the next two years.

---

# Technology Stack

Frontend

- Next.js
- React
- TypeScript
- TailwindCSS

Backend

- NestJS
- TypeScript

Database

- PostgreSQL

ORM

- Prisma 7

Database Driver

- PostgreSQL Driver Adapter

Infrastructure

- Docker
- Docker Compose

Package Manager

- pnpm

Monorepo

apps/
packages/
docs/
docker/

---

# Current Repository Structure

information-os/

apps/
api/
web/

packages/
shared/
ui/

docs/
docker/

---

# Backend Structure

src/

common/
config/
database/
prisma/

modules/

main.ts
app.module.ts

Every business feature belongs under modules/.

---

# Current Domain

Information

Current fields

id
title
description
content
type
status
createdAt
updatedAt

Enums

InformationType

NOTE
ARTICLE
BOOKMARK
LINK
PDF
AI_SUMMARY

InformationStatus

ACTIVE
ARCHIVED
DELETED

---

# API Design Principles

REST

Controller
↓

Service
↓

Repository (future)

↓

Prisma

↓

PostgreSQL

Controllers never directly access Prisma.

Business logic belongs in Services.

---

# Validation

DTOs

Validation using class-validator.

Client never sends:

id
status
createdAt
updatedAt

Those belong to the server.

---

# Prisma Decisions

Using Prisma 7.

Using PostgreSQL Adapter.

Do not downgrade to Prisma 6.

Migrations are mandatory.

Every schema change must create a migration.

---

# Docker Decisions

Database runs only inside Docker.

Never require local PostgreSQL installation.

docker compose is the standard development workflow.

---

# Documentation Strategy

Architecture Decision Records (ADR)

Engineering Journal

Roadmap

Database documentation

Every sprint updates documentation.

---

# Git Strategy

Single Git repository.

No nested repositories.

Branch

main

Every sprint ends with

Commit

Push

Annotated Tag

Sprint Tags

sprint-0

sprint-1

sprint-2

...

---

# Sprint Progress

Sprint 0

Completed

Monorepo

Next.js

Repository initialization

Sprint 1

Completed

NestJS

Docker

PostgreSQL

Prisma 7

Driver Adapter

Swagger

Health endpoint

Database migration

Sprint 2

Current

Information Module

Current work

DTOs

CRUD

Validation

Pagination

Search

---

# Definition of Done

Every feature requires

Prisma Model

Migration

DTO

Validation

Controller

Service

Repository (when needed)

Swagger

Tests

Documentation

Git Commit

---

# Coding Standards

Use dependency injection.

Avoid business logic inside controllers.

Prefer composition over duplication.

Use meaningful names.

Keep modules cohesive.

Document architectural decisions.

---

# Future Architecture

Eventually

Authentication

Users

Organizations

Workspaces

Tags

Categories

Attachments

Knowledge Graph

Embeddings

Vector Search

LLM Integration

Prompt Library

Agent Framework

Notifications

Integrations

Version History

Audit Logs

Public API

Marketplace

Analytics

Billing

RBAC

Feature Flags

Plugin SDK

Enterprise Features

The architecture should remain flexible enough to support these capabilities without major rewrites.

---

# CTO Guidance

This repository should feel like a production system, not a tutorial.

Whenever making engineering decisions:

1. Choose clarity over cleverness.
2. Choose maintainability over shortcuts.
3. Avoid premature optimization.
4. Keep architecture simple until complexity is justified.
5. Explain why a decision is made, not just what to code.
6. Build incrementally with working software at the end of each sprint.

The objective is not only to ship features but to create a codebase that another experienced engineer can understand, extend, and trust.

# Backend Architecture

## Information Module

```
HTTP Request
      │
      ▼
InformationController
      │
      ▼
InformationService
      │
      ▼
PrismaService
      │
      ▼
Prisma Client
      │
      ▼
PostgreSQL
```

## Design Principles

- Thin Controllers
- Business logic inside Services
- DTO based validation
- Prisma as the data access layer
- Modular feature-based architecture

## Module Structure

```
modules/
    information/
        controller
        service
        dto/
        entities/
```

## Query Pipeline

```
Query DTO
      │
      ▼
Validation
      │
      ▼
Dynamic Prisma Where Clause
      │
      ▼
Database Query
      │
      ▼
Paginated Response
```

                     HTTP Request
                           │
                           ▼
                 RequestId Middleware
                           │
                           ▼
                  Validation Pipe
                           │
                           ▼
                     Controller
                           │
                           ▼
                       Service
                           │
                           ▼
                    Repository
                           │
                           ▼
                        Prisma
                           │
                           ▼
                     PostgreSQL
                           ▲
                           │
                 Response Interceptor
                           ▲
                           │
                 Logging Interceptor
                           ▲
                           │
                 Exception Filter
