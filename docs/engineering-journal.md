# Engineering Journal

This document records the engineering work, problems, decisions, solutions, and lessons learned while building Information OS.

The purpose is not only to document what was implemented, but also why decisions were made and what engineering principles were learned from real implementation problems.

---

# 2026-06-28

# Sprint 0 — Project Setup

## Completed

- Next.js setup
- Monorepo initialization
- Git configuration

## Problems

### pnpm v11 build approval issue

## Root Cause

Supply-chain build policy in pnpm v11.

## Solution

- Switched to pnpm v10.
- Recreated the frontend.

## Lessons Learned

- Pin development tools.
- Validate every setup step.
- Build on a stable foundation.
- Tooling decisions can affect the entire development workflow.

---

# Sprint 1 — Backend & Infrastructure Foundation

## Completed

- NestJS setup
- Global ValidationPipe
- CORS configuration
- Health endpoint
- Docker
- PostgreSQL
- Prisma 7
- PostgreSQL Driver Adapter
- Swagger
- Database migrations

## NestJS Lessons

- `ValidationPipe` requires `class-validator` and `class-transformer`.
- API versioning and global prefixes should be configured from the beginning.
- Feature-first architecture scales better than file-type architecture.
- Controllers should remain thin.
- Business logic belongs inside services.
- Shared infrastructure belongs inside common modules.

---

# Docker

## Learned

Docker packages applications and their dependencies into containers.

## Benefits

- Reproducible environments
- Easy onboarding
- Infrastructure as Code
- Production parity

## Important Concepts

### Images

Blueprint used to create containers.

Example:

```text
postgres:17
Containers

Running instance of an image.

Example:

information-os-postgres
Volumes

Persistent storage for containers.

Even if the PostgreSQL container is removed, data survives inside the Docker volume.

Networks

Docker creates an isolated network where containers communicate securely.

Problems
Docker daemon was not running
Root Cause

Docker Desktop was not started.

Solution

Started Docker Desktop and reran Docker Compose.

Production Notes

Infrastructure should exist before application logic.

Infrastructure should be version-controlled.

Development and production environments should remain as consistent as practical.

Sprint 1 — Infrastructure Milestone
Objective

Create a reproducible development environment using Docker and PostgreSQL.

Achievements
Installed and configured Docker Desktop.
Started PostgreSQL using Docker Compose.
Created a persistent Docker volume.
Created an isolated Docker network.
Verified database startup using Docker logs.
Problems Encountered
Docker daemon not running

Root Cause

Docker Desktop was not started.

Resolution

Started Docker Desktop and reran Docker Compose.

Lessons Learned
Containers are disposable.
Volumes store persistent data.
Images are immutable blueprints.
Docker Compose manages infrastructure declaratively.
Infrastructure should be version-controlled.
Development and production environments should remain consistent.
Production Notes

Never install project dependencies such as PostgreSQL directly on the host machine when Docker can provide a reproducible environment.

Sprint 1 — Prisma Migration
Objective

Create the database schema using Prisma Migrate.

Achievements
Installed Prisma 7.
Configured Prisma with the shared root .env.
Created the first domain model.
Validated the schema.
Generated and applied migrations.
Synchronized PostgreSQL with the Prisma schema.
Inspected generated SQL.
Lessons Learned
schema.prisma defines the database structure.
Prisma 7 stores connection configuration in prisma.config.ts.
Database migrations are version-controlled.
Migration files represent database version history.
Every schema change should have a migration.
Production environments should use prisma migrate deploy.
Sprint 1 — Prisma Integration
Objective

Introduce Prisma as the ORM layer for Information OS.

Completed
Installed Prisma 7.
Configured Prisma using the shared root .env.
Understood the Prisma 7 configuration model.
Created the first domain model.
Generated and applied the initial migration.
Inspected generated SQL.
Integrated Prisma with NestJS.
Key Learnings
Prisma is not PostgreSQL

Prisma is an ORM and query-generation layer.

The architecture is:

Application
    ↓
Prisma Client
    ↓
PostgreSQL Driver Adapter
    ↓
PostgreSQL
Database responsibilities are separated

PostgreSQL owns:

Data persistence
Transactions
Constraints
Indexes
Relational integrity

Prisma owns:

Schema representation
Type-safe queries
Client generation
Migration workflow
Production Notes
Never modify production databases manually.
Always review generated migration SQL.
Commit every migration to Git.
Use migrate deploy for deployment environments.
Keep database schema changes version-controlled.
Sprint 1 Retrospective
Wins
Successfully configured Docker and PostgreSQL.
Learned Prisma 7 architecture.
Integrated Prisma with NestJS.
Implemented database migrations.
Exposed API documentation through Swagger.
Created a production-style health endpoint.
Challenges
Prisma 7 configuration differs significantly from Prisma 6.
PostgreSQL Driver Adapter configuration.
Environment configuration between Prisma and NestJS.
Docker environment setup.
Lessons Learned

Modern backend systems consist of multiple layers:

Application
    ↓
ORM
    ↓
Driver Adapter
    ↓
Database

Database schema changes should always be version-controlled through migrations.

A singleton PrismaService is the preferred integration pattern in NestJS.

Sprint 2 — Information / Content Core
Objective

Build the first production-style backend domain using NestJS, Prisma and PostgreSQL.

Features Implemented
CRUD APIs
DTO validation using class-validator
Global ValidationPipe
Prisma ORM integration
PostgreSQL persistence
Swagger API documentation
Pagination
Search
Filtering
Dynamic sorting
404 handling
Technical Learnings
NestJS
Thin Controller, Fat Service architecture.
DTO-driven request validation.
Global ValidationPipe.
Exception handling with NestJS exceptions.
Modular feature-based architecture.
Prisma
Prisma Client generation.
PrismaService integration.
Dynamic where clause construction.
Pagination using skip and take.
Sorting using orderBy.
Filtering using Prisma query objects.
Concurrent database operations using Promise.all().
PostgreSQL
Database migrations.
Schema-driven development.
Migration workflow.
CTO Engineering Learnings — Sprint 2
Lesson 1 — APIs Are Products

An API is not just a backend endpoint.

The frontend is a consumer of the API.

Every endpoint should be:

Predictable
Consistent
Validated
Easy to understand
Lesson 2 — Design Before Coding

Before writing code, answer:

What happens when everything succeeds?
What happens if the resource does not exist?
What happens if the client sends invalid data?

The API contract should be designed before implementation.

Lesson 3 — Thin Controllers, Fat Services

Controllers should:

Receive requests.
Validate input.
Delegate to services.

Business logic belongs inside services.

Lesson 4 — DTOs Define Contracts

DTOs are not only validation classes.

They define the public contract between client and server.

Every request entering the application should pass through a DTO.

Lesson 5 — Never Return Ambiguous Responses

Returning null can leave clients guessing.

Use meaningful HTTP status codes.

Examples:

200 → Success
201 → Created
400 → Bad Request
404 → Not Found
Lesson 6 — Design for Growth

Instead of creating many specialized endpoints:

GET /information/latest
GET /information/search
GET /information/filter

Prefer a flexible query-based endpoint:

GET /information?page=1&limit=10&search=nestjs&type=NOTE

Good API design reduces future complexity.

Lesson 7 — Query DTO Pattern

Passing many parameters eventually becomes difficult to maintain.

Instead of:

findAll(page, limit, search, type, status)

Use:

findAll(queryDto)

This keeps APIs scalable.

Lesson 8 — Progressive Query Building

Build database queries incrementally.

where = {}
    ↓
Add Search
    ↓
Add Type
    ↓
Add Status
    ↓
Execute

This keeps complex filters readable.

Lesson 9 — Reuse Business Logic

Avoid duplicating validation logic.

Example:

Update
    ↓
findOne()
    ↓
Update

The same resource validation can be reused across operations.

Lesson 10 — Readability Before Optimization

Readable code is usually more valuable than micro-optimizations.

Optimize only when measurement proves it is necessary.

Avoid premature optimization.

Lesson 11 — Product Thinking

Architecture decisions should begin with product requirements.

Database implementation is a consequence of product design, not the starting point.

Lesson 12 — Pagination Is a Product Feature

Returning all records is not scalable.

List endpoints should eventually support:

Pagination
Search
Sorting
Filtering
Lesson 13 — Single Source of Truth

Business rules should exist only once.

For example, the same filtering rules should be applied consistently to:

findMany()
count()

This prevents inconsistent pagination metadata.

Lesson 14 — Concurrent Independent Operations

Independent database queries can execute concurrently.

Example:

Promise.all([
  prisma.findMany(...),
  prisma.count(...)
])

This keeps implementation simple while improving latency.

Lesson 15 — Build the Simplest Thing That Works

Features should solve today's problem while allowing tomorrow's evolution.

Avoid building infrastructure before the product actually needs it.

Lesson 16 — Documentation Is Engineering

Documentation is not an afterthought.

Architecture decisions, learnings and implementation details should evolve alongside the codebase.

Future engineers should understand:

What was built
Why it was built
What alternatives existed
What problems were encountered
How they were solved
Lesson 17 — Layered Architecture

A controller should contain almost no business logic.

The controller should answer:

Which endpoint?
What input?
Which service method?

The service contains business decisions.

The repository contains persistence concerns.

CTO Principle

A controller should be replaceable.

A service should represent business behaviour.

A repository should isolate persistence.

This creates loose coupling.

Lesson 18 — Layer Boundaries Matter

Each layer should primarily know the layer below it.

Controller
    ↓
Service
    ↓
Repository
    ↓
Prisma
    ↓
PostgreSQL

Avoid unnecessary layer skipping.

This keeps responsibilities clear and makes future changes safer.

Sprint 3 — Enterprise Architecture
Objective

Move Information OS from a basic CRUD implementation toward a modular production-oriented architecture.

Completed
Feature-first backend architecture.
Repository pattern.
Global response interceptor.
Global exception filter.
Request ID handling.
Logging interceptor.
API versioning.
Authentication architecture.
ULID primary key strategy.
Enterprise-oriented domain structure.
Architecture Principle

The application should be organized around business capabilities rather than technical file types.

Example:

modules/
    content/
    folder/
    attachment/
    search/
    auth/

Each module owns its business behaviour.

Authentication
Completed

Authentication was integrated into the backend architecture.

Core principles:

Authentication is separated from business domains.
Authenticated requests carry user identity.
User ownership is enforced at repository/service boundaries.
Protected resources should not rely on client-provided ownership information.
Lesson

Authentication is not only a login feature.

Authentication establishes the identity context used by the rest of the application.

The rest of the system must consistently enforce that identity.

Sprint 4 — Authentication Implementation
Completed
User authentication.
Login flow.
JWT access token flow.
Refresh token architecture.
User-aware resource access.
Authentication guards.
Authentication API integration.
Engineering Lesson

Authentication should be treated as infrastructure used by business modules rather than duplicated inside every feature.

Sprint 5 — Folder Management
Objective

Introduce hierarchical organization of information.

Completed
Folder creation.
Folder retrieval.
Folder update.
Folder deletion.
Favorite/unfavorite.
Archive/restore.
Folder tree.
Parent-child folder relationships.
Sorting.
Search integration.
Folder Tree

The folder hierarchy is represented recursively:

Root Folder
    ↓
Child Folder
    ↓
Grandchild Folder
Engineering Lesson

Hierarchical data introduces recursive application logic.

The implementation should remain simple and readable until scale proves that a more advanced tree-storage strategy is necessary.

Sprint 6 — Content Domain Evolution
Completed

The original Information concept evolved into the current Content domain.

Content supports:

Title
Description
Content type
Visibility
Folder relationship
Favorite state
Archive state
Soft deletion
Duplication
Movement between folders
Search Synchronization

Content mutations are synchronized with the search index.

Create
    ↓
PostgreSQL
    ↓
SearchIndexService
    ↓
OpenSearch

The same principle is applied to updates and other mutations that affect searchable data.

Engineering Lesson

Searchable derived data should be updated after successful persistence.

The transactional database remains the source of truth.

Sprint 7 — Attachment Management
Objective

Introduce file metadata and object storage.

Completed
Attachment metadata.
Attachment creation.
File upload.
Attachment retrieval.
Content ownership validation.
Attachment update.
Attachment deletion.
File extension normalization.
MIME type storage.
File size storage.
Storage provider metadata.
Cloudflare R2 Integration
Architecture
Attachment API
      ↓
CloudflareR2Service
      ↓
Cloudflare R2

PostgreSQL stores attachment metadata while object storage stores the actual file.

Storage Key

Files are organized using a deterministic storage path:

attachments/
    {userId}/
        {contentId}/
            {attachmentId}.{extension}
Upload Flow
Client
   ↓
API
   ↓
Validate file
   ↓
Generate attachment ID
   ↓
Generate storage key
   ↓
Upload to R2
   ↓
Persist attachment metadata
   ↓
Index attachment
Failure Handling

If metadata persistence fails after a successful object upload, the implementation attempts to clean up the uploaded R2 object.

This prevents orphaned storage objects.

Engineering Lesson

External object storage and database metadata are separate systems.

Failure handling must consider both sides.

Sprint 8 — OpenSearch Search Engine
Objective

Introduce a dedicated search engine while keeping PostgreSQL as the transactional source of truth.

Completed
OpenSearch integration.
OpenSearch client.
Search module.
Search repository.
Search service.
Search controller.
Search DTO.
Search index management.
Entity filtering.
Pagination.
Fuzzy matching.
Filename search.
Search relevance scores.
User-level search isolation.
Search Architecture

The current architecture is:

                 ┌────────────────────┐
                 │      Next.js       │
                 └─────────┬──────────┘
                           │
                           ▼
                    ┌─────────────┐
                    │   NestJS    │
                    └──────┬──────┘
                           │
             ┌─────────────┼─────────────┐
             │             │             │
             ▼             ▼             ▼
       PostgreSQL      OpenSearch      Cloudflare R2
       Source of       Search Index    Object Storage
       Truth
Why OpenSearch Exists

PostgreSQL remains responsible for transactional data.

OpenSearch is responsible for search workloads such as:

Full-text matching.
Fuzzy matching.
Relevance scoring.
Filename matching.
Entity filtering.
Search pagination.
Search Index

Current index:

information-os

Supported searchable entities include:

CONTENT
FOLDER
ATTACHMENT
Search Index Synchronization

Search data is derived from PostgreSQL.

The architecture is:

PostgreSQL
    ↓
successful mutation
    ↓
SearchIndexService
    ↓
OpenSearch
Content
Create Content
    ↓
Persist Content
    ↓
Index Content
Update Content
    ↓
Persist Content
    ↓
Re-index Content
Delete Content
    ↓
Soft Delete Content
    ↓
Delete Search Document
Folder
Create / Update / Favorite / Archive
            ↓
      Persist Folder
            ↓
      Index Folder

Deletion removes the corresponding search document.

Attachment
Upload File
    ↓
Persist Metadata
    ↓
Index Attachment

Update operations re-index the attachment.

Deletion removes the attachment from the search index.

Engineering Lesson — Search Is Derived Data

OpenSearch should not become the source of truth for the application.

The correct relationship is:

PostgreSQL
    ↓
Source of Truth

OpenSearch
    ↓
Derived Search Index

If the search index is lost, the application should be able to rebuild it from PostgreSQL data.

This separation allows search infrastructure to evolve independently from transactional persistence.

Search Index Rebuild

A rebuild capability was introduced to allow the search index to be reconstructed from the database.

The conceptual flow is:

PostgreSQL
    ↓
Read current entities
    ↓
Clear / recreate search documents
    ↓
OpenSearch
Engineering Lesson

Derived infrastructure should have a recovery path.

A search index should never be treated as irreplaceable data.

Search Security

Search queries are filtered by authenticated user identity.

Conceptually:

Authenticated User
        ↓
userId filter
        ↓
OpenSearch

This prevents one user's indexed documents from being returned to another user.

Engineering Lesson

Security boundaries must exist at the search layer too.

Authentication at the HTTP layer alone is not sufficient if the search repository can query data without enforcing ownership.

Search Query Design

The search implementation combines:

multi_match
match
wildcard
Fuzzy matching
Field boosting

Important fields include:

title
name
description
contentType
extension
mimeType
originalFileName

Fields such as titles and names receive higher relevance weighting.

Engineering Lesson

Search is not simply a database LIKE query.

Search quality depends on:

Field selection
Field weighting
Tokenization
Fuzziness
Exact matching
Partial matching
Ranking
Search Pagination

Search supports:

page
limit
total
totalPages

The implementation uses OpenSearch pagination with:

from
size

and enables:

track_total_hits

to produce accurate pagination metadata.

Engineering Lesson

Search pagination should return both results and enough metadata for the client to build a predictable pagination experience.

Search Testing

Search service tests were added as part of the backend test suite.

The test suite verifies the search service behaviour and integration with the repository abstraction.

Sprint 9 — Backend Testing
Completed Test Suites

Current service-level test suites include:

content.service.spec.ts
attachment.service.spec.ts
folder.service.spec.ts
search.service.spec.ts
Verified Result
Test Suites: 4 passed, 4 total
Tests:       28 passed, 28 total
Content Tests

Verified:

Service definition.
Create and index.
Update and re-index.
Remove and delete from search index.
Archive and re-index.
Restore and re-index.
Favorite and re-index.
Move and re-index.
Duplicate and index.
Engineering Lesson

Tests should verify important side effects, not only return values.

For example:

Content update
    ↓
Database update
    ↓
Search re-index

A test should verify both the returned content and the search indexing side effect.

Test Strategy Lesson

A service test should answer:

Did the operation return the correct result?

and where relevant:

Did the required side effect happen?

Examples:

Create Content
    ↓
Repository.create()
    ↓
SearchIndexService.indexContent()

Both behaviours matter.

Sprint 10 — Cloud Database & Migration Verification
Objective

Verify the production-style PostgreSQL environment and migration workflow.

Environment

The database is hosted on Aiven PostgreSQL.

The application connects using PostgreSQL TLS configuration.

Migration Verification

The database was verified using:

pnpm exec prisma migrate deploy

Result:

All migrations have been successfully applied.

Then:

pnpm exec prisma migrate status

Result:

Database schema is up to date!

Then:

pnpm exec prisma generate

Prisma Client was successfully generated.

Engineering Lesson

Database deployment should be verified using the migration system rather than assuming that the database is correct.

Prisma Introspection Problem
Problem

Running:

pnpm exec prisma db pull

returned:

P4001 The introspected database was empty
Investigation

The database was independently verified and contained application tables including:

Attachment
Content
ContentBlock
ContentTag
Folder
RefreshToken
Tag
User
_prisma_migrations

The database also contained the expected user data.

Resolution

The migration deployment was run:

pnpm exec prisma migrate deploy

All seven migrations were applied successfully.

Then:

pnpm exec prisma migrate status

confirmed:

Database schema is up to date!

Prisma Client was regenerated successfully.

Engineering Lesson

A tool-level introspection error should not immediately be interpreted as proof that the actual database is empty.

Verify independently:

Database
    ↓
Tables
    ↓
Migration state
    ↓
Application connectivity

Different database tools can expose different failure modes.

PostgreSQL TLS Problem
Problem

Login failed with:

Error opening a TLS connection:
self-signed certificate in certificate chain

The failure occurred while Prisma attempted:

prisma.user.findUnique()
Important Observation

The SQL query itself was not the problem.

The connection failed before the query could execute successfully.

Investigation

The PostgreSQL connection string and SSL configuration were inspected.

The environment was configured for the current Aiven PostgreSQL environment.

Engineering Lesson

When a database query fails at runtime, distinguish between:

Application logic error

and:

Database connection / TLS error

The stack trace can reveal whether the failure occurred during query execution or connection establishment.

OpenSearch Infrastructure Verification
OpenSearch Version

The deployed OpenSearch cluster reported:

distribution: opensearch
version: 3.6.0
Index

The application index:

information-os

was successfully created.

Verification

The OpenSearch cluster was inspected using the indices endpoint.

The index reported:

health: green
status: open

and application documents were successfully indexed.

Engineering Lesson

Infrastructure should be verified independently from application endpoints.

For search infrastructure, verify:

Cluster
    ↓
Index
    ↓
Documents
    ↓
Application Search API

This makes debugging significantly easier.

Search Debugging Lesson

A successful search API response with zero results does not necessarily mean the query implementation is broken.

The investigation path should be:

API request
    ↓
Authentication
    ↓
Search repository
    ↓
OpenSearch connection
    ↓
Index existence
    ↓
Document count
    ↓
Document contents
    ↓
Query filters

This layered debugging approach helped identify whether the problem was:

Authentication
Database
Index creation
Index population
Query construction
Entity filtering
User filtering
Engineering Lesson — Source of Truth vs Derived Systems

Information OS now contains multiple persistence-related systems:

PostgreSQL
    ↓
Transactional source of truth

OpenSearch
    ↓
Derived search index

Cloudflare R2
    ↓
Object storage

These systems have different responsibilities.

They should not be treated as interchangeable.

Engineering Lesson — External Systems Require Failure Handling

When application logic crosses system boundaries:

API
 ↓
PostgreSQL
 ↓
OpenSearch

or:

API
 ↓
R2
 ↓
PostgreSQL

failure can occur at any boundary.

The implementation should therefore consider:

Successful operation.
Partial failure.
Cleanup.
Retry/rebuild strategy.
Observability.
Engineering Lesson — Rebuildability

Any derived system should be rebuildable.

For OpenSearch:

PostgreSQL
    ↓
Read source data
    ↓
Recreate search documents
    ↓
OpenSearch

This reduces operational risk.

The same principle should guide future derived systems such as:

Vector indexes.
Caches.
Materialized search representations.
AI embeddings.
Engineering Lesson — Do Not Overload PostgreSQL

PostgreSQL is excellent for transactional persistence.

It should not automatically become the solution for every workload.

Information OS now separates concerns:

Transactional data
        ↓
PostgreSQL

Search workload
        ↓
OpenSearch

Binary object storage
        ↓
Cloudflare R2

This is an example of introducing specialized infrastructure only when the product requirement justifies it.

Engineering Lesson — Infrastructure Should Follow Product Requirements

The project did not introduce every future technology immediately.

The architecture intentionally leaves room for future capabilities such as:

Redis
Queue workers
AI services
Vector search
Knowledge graph
Notifications
Collaboration

The principle is:

Future-ready
≠
Build everything today

The goal is:

Simple today
+
Clear extension points
Engineering Lesson — MVP vs Future Architecture

The project should distinguish between:

Required for MVP

and:

Required for long-term vision

This prevents premature complexity.

Examples of capabilities that can evolve after MVP include:

Semantic search.
Vector search.
RAG.
AI agents.
OCR.
Collaboration.
Advanced RBAC.
Knowledge graph.
Notifications.
Analytics.
Marketplace.
Plugin ecosystem.

These are deferred capabilities, not forgotten capabilities.

Engineering Lesson — Deferred Does Not Mean Forgotten

Every feature deliberately postponed beyond MVP should be recorded in the roadmap.

The deferred backlog should contain:

Feature
Reason for deferral
Expected future value
Dependencies
Potential architecture impact

This keeps MVP scope controlled without losing the long-term product vision.

Current Architecture Learning

Information OS has evolved from:

Next.js
    ↓
NestJS
    ↓
Prisma
    ↓
PostgreSQL

into:

                         ┌───────────────┐
                         │    Next.js    │
                         └───────┬───────┘
                                 │
                                 ▼
                         ┌───────────────┐
                         │    NestJS     │
                         └───────┬───────┘
                                 │
              ┌──────────────────┼──────────────────┐
              │                  │                  │
              ▼                  ▼                  ▼
        PostgreSQL          OpenSearch         Cloudflare R2
       Source of Truth     Search Index        Object Storage

The frontend remains API-first and should consume these capabilities through the NestJS API rather than directly accessing infrastructure.

Current Backend Domain Architecture
modules/
│
├── auth/
│
├── content/
│
├── folder/
│
├── attachment/
│
└── search/

Each feature follows the application's modular architecture.

Typical flow:

Controller
    ↓
Service
    ↓
Repository
    ↓
Prisma
    ↓
PostgreSQL

Search additionally introduces:

Service
    ↓
Search Repository
    ↓
OpenSearch
Current Search Integration Architecture
ContentService
      │
      └──────► SearchIndexService
                         │
                         ▼
                    OpenSearch

FolderService
      │
      └──────► SearchIndexService
                         │
                         ▼
                    OpenSearch

AttachmentService
      │
      └──────► SearchIndexService
                         │
                         ▼
                    OpenSearch

This keeps search synchronization logic centralized rather than duplicating OpenSearch operations throughout every domain.

Current Attachment Architecture
AttachmentController
        ↓
AttachmentService
        ↓
 ┌──────┴──────────────┐
 │                     │
 ▼                     ▼
Repository        CloudflareR2Service
 │                     │
 ▼                     ▼
PostgreSQL          R2 Object
 │
 └──────────► SearchIndexService
                    ↓
               OpenSearch
Current Content Architecture
ContentController
        ↓
ContentService
        ↓
ContentRepository
        ↓
PostgreSQL

ContentService
        ↓
SearchIndexService
        ↓
OpenSearch

The transactional operation remains separated from the search indexing concern.

Current Folder Architecture
FolderController
        ↓
FolderService
        ↓
FolderRepository
        ↓
PostgreSQL

FolderService
        ↓
SearchIndexService
        ↓
OpenSearch
CTO Principle — Keep the Source of Truth Clear

When multiple systems store representations of the same business data, explicitly identify the source of truth.

For Information OS:

PostgreSQL = Source of Truth
OpenSearch  = Derived Search Representation
R2          = Binary Object Storage

This principle should continue to guide future infrastructure decisions.

CTO Principle — Make Side Effects Explicit

A business operation may have multiple effects.

For example:

Update Content
    ↓
Update PostgreSQL
    ↓
Update OpenSearch

The code and tests should make these effects visible.

Hidden side effects make systems difficult to debug and maintain.

CTO Principle — Observability Is Part of the Architecture

The application already uses structured logging and request-level logging infrastructure.

Future monitoring should build on this foundation.

Important signals include:

API latency.
Error rate.
Database errors.
OpenSearch errors.
R2 upload failures.
Search indexing failures.
Authentication failures.
Background job failures.
CTO Principle — Security Must Follow the Data

Security is not only authentication.

The application must enforce ownership at the point where data is accessed.

Examples:

User
  ↓
Content ownership

User
  ↓
Folder ownership

User
  ↓
Attachment through Content ownership

User
  ↓
Search user filter

Every new data access path should ask:

Can this user access this resource?
CTO Principle — Production Thinking

The project should behave like a production system rather than a tutorial.

Every feature should consider:

Happy path
Failure path
Validation
Security
Persistence
Side effects
Testing
Observability
Documentation
Deployment
CTO Principle — Build Incrementally

The project follows:

Design
    ↓
Implement
    ↓
Test
    ↓
Verify
    ↓
Document
    ↓
Commit

Each completed milestone should leave the system in a working state.

Current Testing Status

The backend currently has service-level test coverage for:

Content
Attachment
Folder
Search

Verified:

4 Test Suites
28 Tests
28 Passed

This establishes the foundation for expanding tests as the frontend and remaining MVP capabilities are implemented.

Current MVP Status
Completed Backend Capabilities
Authentication                 ✅
Content Management             ✅
Folder Management              ✅
Attachment Management          ✅
Cloudflare R2                  ✅
OpenSearch                     ✅
Search                         ✅
Search Pagination              ✅
Search Entity Filtering        ✅
Search User Isolation          ✅
Search Index Synchronization   ✅
Search Index Rebuild           ✅
Service Tests                  ✅
Database Migrations            ✅
Cloud PostgreSQL Verification  ✅
OpenSearch Verification        ✅
Current Focus
Frontend Architecture
        ↓
UI/UX Design System
        ↓
Frontend MVP
        ↓
Full-stack Integration
        ↓
MVP Hardening
        ↓
Deployment
Post-MVP Engineering Areas

The following areas are intentionally deferred until the MVP is stable.

Search
Semantic search.
Vector search.
Hybrid search.
Advanced ranking.
Query understanding.
AI
AI summaries.
AI chat.
RAG.
Automatic tagging.
AI categorization.
Knowledge graph.
AI agents.
Document Intelligence
OCR.
PDF extraction.
Document parsing.
Thumbnail generation.
Preview generation.
Advanced document processing.
Collaboration
Team workspaces.
Sharing.
Permissions.
Organizations.
Advanced RBAC.
Audit logs.
Collaboration features.
Platform
Notifications.
Background jobs.
Integrations.
Public API.
Plugin SDK.
Marketplace.
Analytics.
Billing.
Feature flags.
Final Engineering Principles
1. Clarity Over Cleverness

Prefer understandable systems over clever abstractions.

2. Maintainability Over Shortcuts

Code should be understandable by another experienced engineer.

3. Design Before Coding

Understand the problem and boundaries before implementing.

4. Keep Controllers Thin

Controllers coordinate HTTP concerns.

5. Keep Business Logic in Services

Services represent application behaviour.

6. Isolate Persistence

Repositories isolate database access.

7. Keep the Source of Truth Explicit

PostgreSQL remains the transactional source of truth.

8. Treat Derived Systems as Rebuildable

OpenSearch and future indexes should be recoverable from source data.

9. Make Side Effects Explicit

Database mutations and search/storage side effects should be visible and testable.

10. Validate at Boundaries

Validate external input before it reaches business logic.

11. Secure Every Data Access Path

Authentication alone does not guarantee authorization.

12. Test Behaviour and Side Effects

Tests should verify important business consequences.

13. Document Why

Documentation should capture reasoning, not only implementation.

14. Avoid Premature Optimization

Introduce complexity when real requirements justify it.

15. Build Incrementally

Every sprint should produce working software.

16. Deferred Features Must Be Tracked

Post-MVP does not mean forgotten.

Every intentionally deferred capability belongs in the roadmap.
```
