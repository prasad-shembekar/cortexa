# Information OS — System Architecture

Version: 2.0

Status: Active

This document describes the current architecture of Information OS and the
architectural principles that guide future development.

The architecture is intentionally designed to support the long-term vision of
Information OS as an AI-native personal and enterprise knowledge operating
system while keeping the current MVP implementation simple and maintainable.

---

# 1. Product Architecture Vision

Information OS is not designed as a simple CRUD application.

The long-term objective is to build a platform that allows users to:

- Collect information
- Organize information
- Search information
- Understand information
- Connect information
- Automate information workflows
- Collaborate around information
- Use AI to interact with their knowledge

The architecture therefore separates:

- Transactional data
- Search infrastructure
- Object storage
- Application/business logic
- API contracts
- Frontend presentation

This allows future capabilities such as:

- Semantic search
- Vector search
- AI/RAG
- Knowledge graphs
- AI agents
- Collaboration
- Organizations
- RBAC
- Audit logs
- Integrations
- Analytics
- Public APIs

to be introduced without requiring a fundamental rewrite of the core system.

---

# 2. Current High-Level Architecture

```text
                         ┌─────────────────────┐
                         │      Next.js        │
                         │      Frontend       │
                         └──────────┬──────────┘
                                    │
                                  REST
                                    │
                                    ▼
                         ┌─────────────────────┐
                         │      NestJS         │
                         │        API          │
                         └──────────┬──────────┘
                                    │
                  ┌─────────────────┼──────────────────┐
                  │                 │                  │
                  ▼                 ▼                  ▼
        ┌────────────────┐ ┌────────────────┐ ┌──────────────────┐
        │  PostgreSQL    │ │   OpenSearch   │ │  Cloudflare R2   │
        │ Source of Truth│ │ Search Index   │ │ Object Storage   │
        └────────────────┘ └────────────────┘ └──────────────────┘
Architectural Roles
Next.js

Responsible for:

User interface
Client interaction
Rendering
Authentication interaction
Calling REST APIs

The frontend does not directly access PostgreSQL, OpenSearch, or Cloudflare R2.

NestJS

Responsible for:

HTTP API
Authentication
Validation
Business logic
Authorization
Repository orchestration
Search orchestration
Storage orchestration

NestJS is the primary application boundary.

PostgreSQL

PostgreSQL is the primary transactional source of truth.

It stores:

Users
Authentication data
Content
Folders
Attachments metadata
Tags
Content blocks
Refresh tokens
Other relational domain data

Transactional state must not depend on OpenSearch availability.

OpenSearch

OpenSearch is the derived search infrastructure.

It is responsible for:

Full-text search
Fuzzy search
Relevance scoring
Search pagination
Entity filtering
Cross-entity search

OpenSearch is not the primary source of truth.

The PostgreSQL database remains authoritative.

Cloudflare R2

Cloudflare R2 is used for object/file storage.

It stores binary objects such as:

Uploaded documents
PDFs
Other future attachments

PostgreSQL stores attachment metadata and the storage path.

3. Current Technology Stack
Frontend
Next.js
React
TypeScript

Current frontend architecture uses the Next.js App Router.

TailwindCSS is part of the intended frontend technology direction.

Backend
NestJS
TypeScript
REST APIs
Database
PostgreSQL

PostgreSQL is the primary transactional database.

ORM
Prisma 7
PostgreSQL Driver Adapter

Prisma is responsible for:

Schema definition
Type-safe database access
Migration generation
Migration execution
Prisma Client generation
Search
OpenSearch

Current verified OpenSearch version:

3.6.0
Object Storage
Cloudflare R2
Infrastructure
Docker
Docker Compose
Aiven PostgreSQL
Aiven OpenSearch
Package Manager
pnpm
Repository

Monorepo managed through Git.

4. Monorepo Structure
information-os/

├── apps/
│   ├── api/
│   └── web/
│
├── packages/
│   ├── shared/
│   ├── ui/
│   ├── types/
│   └── config/
│
├── docs/
│
├── docker/
│
└── package.json
Application Responsibilities
apps/api

Contains:

NestJS application
Domain modules
Authentication
REST APIs
Repositories
Prisma integration
Search integration
Storage integration
Tests
apps/web

Contains:

Next.js application
UI
Frontend components
Pages
Client-side application behavior
packages/

Contains reusable code shared across applications.

Examples:

Shared types
UI components
Configuration
Common utilities
5. Backend Architecture

Information OS follows a feature-first modular architecture.

apps/api/src/

├── common/
├── config/
├── database/
├── modules/
│
├── app.module.ts
└── main.ts

Business capabilities belong under modules/.

Current major modules include:

modules/

├── auth/
├── content/
├── folder/
├── attachment/
└── search/
6. Feature Module Architecture

Each feature should remain cohesive.

Typical structure:

feature/
│
├── feature.controller.ts
├── feature.service.ts
├── feature.repository.ts
│
├── dto/
│   ├── create-*.dto.ts
│   ├── update-*.dto.ts
│   └── query-*.dto.ts
│
└── *.spec.ts

The exact structure may vary when a feature requires additional components.

The principle is:

A feature should own the code necessary to implement its business capability.

7. Request Processing Pipeline
HTTP Request
      │
      ▼
Request ID / Middleware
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

Cross-cutting infrastructure operates around this flow.

                    HTTP Request
                         │
                         ▼
                 Request ID / Middleware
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
                         │
                         ▼
                Response Interceptor

Logging and exception handling remain cross-cutting concerns.

8. Controller Responsibilities

Controllers are intentionally thin.

Controllers should:

Receive HTTP requests
Receive validated DTOs
Extract authenticated user context
Call services
Return service results

Controllers should not:

Contain database queries
Contain business rules
Construct complex Prisma queries
Directly access Prisma
Implement search infrastructure logic
Implement storage infrastructure logic
9. Service Responsibilities

Services contain application/business orchestration.

Services are responsible for:

Business workflows
Calling repositories
Coordinating infrastructure services
Logging important operations
Maintaining application-level behavior

Example:

ContentService
      │
      ├── ContentRepository
      │
      └── SearchIndexService

For a content mutation:

HTTP Request
      │
      ▼
ContentController
      │
      ▼
ContentService
      │
      ├───────────────► ContentRepository
      │                       │
      │                       ▼
      │                  PostgreSQL
      │
      └───────────────► SearchIndexService
                              │
                              ▼
                          OpenSearch
10. Repository Pattern

The backend uses the Repository Pattern for domain data access.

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

Repositories are responsible for:

Database queries
Persistence
Entity retrieval
Query construction
Database-specific operations

Services should not directly construct Prisma queries when the operation
belongs to a repository.

This separation improves:

Testability
Maintainability
Encapsulation
Replaceability
Readability
11. Database Architecture

PostgreSQL is the system of record.

NestJS
   │
   ▼
Repository
   │
   ▼
Prisma 7
   │
   ▼
PostgreSQL

The database contains relational domain state.

Current domain entities include:

User
Content
ContentBlock
Folder
Attachment
Tag
ContentTag
RefreshToken

The exact schema is defined in:

apps/api/prisma/schema.prisma
12. Prisma Architecture

Information OS uses Prisma 7 with the PostgreSQL driver adapter.

Application
     │
     ▼
PrismaService
     │
     ▼
Prisma Client
     │
     ▼
PostgreSQL Driver Adapter
     │
     ▼
PostgreSQL

Prisma responsibilities include:

Type-safe queries
Schema management
Migration management
Client generation

Database schema changes must use migrations.

13. Database Migration Strategy

Database changes follow:

Schema Change
     │
     ▼
Prisma Migration
     │
     ▼
Review Migration SQL
     │
     ▼
Commit Migration
     │
     ▼
migrate deploy

Production databases must not be modified manually when a migration can
represent the change.

Migration files are version-controlled.

14. Content Domain

Content is the core information entity.

A content item may represent:

Note
Article
Bookmark
Link
Other information types supported by the domain model

Content may belong to a Folder.

User
 │
 └── Content
       │
       ├── Folder
       ├── Attachment
       ├── Tags
       └── Content Blocks

Content supports operations such as:

Create
Read
Update
Delete
Archive
Restore
Favorite
Move
Duplicate
15. Folder Architecture

Folders organize content hierarchically.

User
 │
 └── Folder
       │
       ├── Folder
       │    └── Folder
       │
       └── Content

Folders support:

Creation
Updating
Favorite
Archive
Restore
Delete
Hierarchical tree retrieval

Folder hierarchy is represented through:

parentFolderId
16. Attachment Architecture

Attachments have two separate concerns:

PostgreSQL
    │
    └── Attachment Metadata

Cloudflare R2
    │
    └── Binary Object

The database stores:

Attachment ID
Content ID
Original filename
Extension
MIME type
Size
Storage provider
Storage path
Thumbnail path
Metadata
Checksum

Cloudflare R2 stores the actual object.

17. Attachment Upload Flow
Client
   │
   ▼
Attachment API
   │
   ▼
AttachmentService
   │
   ├──────────────► Cloudflare R2
   │                     │
   │                     ▼
   │                 File Upload
   │
   ▼
AttachmentRepository
   │
   ▼
PostgreSQL

The storage object is uploaded before attachment metadata is persisted.

If persistence fails after an upload, cleanup attempts to remove the uploaded
object from R2.

18. Search Architecture

OpenSearch is a dedicated search subsystem.

                    ┌─────────────────┐
                    │   PostgreSQL    │
                    │ Source of Truth │
                    └────────┬────────┘
                             │
                       Application
                             │
                             ▼
                    SearchIndexService
                             │
                             ▼
                    ┌─────────────────┐
                    │   OpenSearch    │
                    │  Derived Index  │
                    └─────────────────┘

The current OpenSearch index is:

information-os
19. Searchable Entity Types

The search subsystem currently supports:

CONTENT
FOLDER
ATTACHMENT

Search requests support:

Query text
Entity type
Pagination
User isolation

Example:

GET /v1/search?q=auth&type=CONTENT&page=1&limit=10
20. Search Query Strategy

The current search implementation combines:

Multi-match search

Searches relevant fields such as:

title
name
description
contentType
extension
mimeType
Filename matching

Attachments support:

originalFileName

with fuzzy matching.

Wildcard matching

Filename substring matching is also supported.

Fuzzy search

Fuzziness is enabled to improve tolerance for small spelling differences.

21. Search Security

Search results are filtered by authenticated user.

The search query always includes the user's identity as a filter.

Search Request
      │
      ▼
Authenticated User
      │
      ▼
userId filter
      │
      ▼
OpenSearch

A user must never receive another user's indexed entities.

Entity type filtering is applied when requested.

22. Search Pagination

Search uses:

page
limit

and calculates:

from = (page - 1) * limit

The response includes:

{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 0,
    "totalPages": 0
  }
}

This keeps search behavior consistent with the REST API pagination model.

23. Search Index Synchronization

OpenSearch contains derived data.

Therefore PostgreSQL remains authoritative.

The current synchronization model is application-driven.

Create
Create Entity
     │
     ▼
PostgreSQL
     │
     ▼
SearchIndexService
     │
     ▼
OpenSearch
Update
Update Entity
     │
     ▼
PostgreSQL
     │
     ▼
SearchIndexService
     │
     ▼
OpenSearch
Delete
Delete Entity
     │
     ▼
PostgreSQL
     │
     ▼
SearchIndexService
     │
     ▼
Delete OpenSearch Document

This applies to:

Content
Folder
Attachment
24. Search Index Consistency

OpenSearch is a derived representation.

Therefore:

PostgreSQL
    =
Authoritative State

and:

OpenSearch
    =
Search Projection

The system must never treat OpenSearch as the primary database.

If OpenSearch becomes unavailable:

Transactional database operations should remain conceptually independent.
Search functionality may become temporarily unavailable.
The index can be rebuilt from PostgreSQL.

The rebuild capability is therefore an important recovery mechanism.

25. Search Index Rebuild

The system supports rebuilding the search index.

Conceptually:

PostgreSQL
     │
     ▼
Read Domain Entities
     │
     ▼
SearchIndexService
     │
     ▼
OpenSearch
     │
     ▼
Rebuilt information-os index

This allows the search projection to be regenerated from the source of truth.

26. Authentication Architecture

Authentication is handled by the NestJS backend.

The frontend communicates with authentication APIs rather than directly
accessing authentication storage.

Conceptually:

Client
  │
  ▼
Auth Controller
  │
  ▼
Auth Service
  │
  ▼
User Repository
  │
  ▼
PostgreSQL

Authenticated requests use bearer access tokens.

User identity is propagated into application operations and search filtering.

Refresh-token infrastructure is persisted in PostgreSQL.

27. API Architecture

The backend exposes versioned REST APIs.

Current API structure follows:

/v1/...

Examples:

/v1/search

The API uses:

DTO validation
Consistent response structure
HTTP status codes
Request IDs
Exception handling
Logging
Swagger documentation
28. API Response Architecture

Responses follow a consistent envelope.

Successful responses follow the general structure:

{
  "success": true,
  "message": "Request successful",
  "timestamp": "...",
  "requestId": "...",
  "data": {}
}

Paginated operations additionally return:

{
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 0,
    "totalPages": 0
  }
}

This creates predictable API contracts for frontend consumers.

29. Validation Architecture

DTOs define API input contracts.

The application uses:

class-validator
class-transformer
Global ValidationPipe

Example:

HTTP Request
     │
     ▼
DTO Transformation
     │
     ▼
Validation
     │
     ├── Invalid → 400
     │
     ▼
Controller

Clients do not control server-owned fields such as:

IDs
timestamps
ownership
system state
30. Error Handling

The application uses centralized exception handling.

The goal is to provide:

Consistent HTTP errors
Predictable response structures
Useful messages
Request IDs
Appropriate logging

Business services should throw meaningful NestJS exceptions rather than
returning ambiguous null values.

31. Logging Architecture

Logging is implemented as a cross-cutting concern.

The application uses Winston.

Important operations log contextual information such as:

User ID
Entity ID
Content ID
Attachment ID
Storage key
Operation name
Errors

Logs should help diagnose production failures without exposing sensitive data.

32. Testing Architecture

The backend uses Jest.

Current service-level tests cover:

ContentService
AttachmentService
FolderService
SearchService

Current verified test status:

Test Suites: 4 passed
Tests:       28 passed

Tests verify both:

Business behavior
Important side effects

For example, content mutations also verify search indexing behavior.

33. Frontend Architecture

The frontend uses:

Next.js
React
TypeScript
App Router

The frontend follows an API-first approach.

Browser
   │
   ▼
Next.js
   │
   ▼
REST API
   │
   ▼
NestJS

The frontend must not directly access:

PostgreSQL
Prisma
OpenSearch
Cloudflare R2 credentials
34. Frontend Rendering Philosophy

Use Server Components where appropriate.

Use Client Components only when interactive browser behavior requires them.

Examples of client-side behavior include:

Form interaction
Search input
Filters
Drag/drop
File selection
Rich editing
Interactive dialogs

The frontend architecture should minimize unnecessary client-side state.

35. Frontend Application Shell

The frontend MVP will be organized around an Information OS application shell.

Conceptually:

┌────────────────────────────────────────────────────┐
│                     Header                         │
├──────────────┬─────────────────────────────────────┤
│              │                                     │
│   Sidebar    │            Main Content             │
│              │                                     │
│   Search     │                                     │
│   Folders    │                                     │
│   Content    │                                     │
│   Favorites  │                                     │
│   Archive    │                                     │
│              │                                     │
└──────────────┴─────────────────────────────────────┘

The detailed UI/UX design system will be documented separately before
large-scale frontend implementation.

36. Security Boundaries

The architecture follows these boundaries:

Browser
   │
   │ HTTPS / REST
   ▼
NestJS API
   │
   ├── Authentication
   ├── Authorization
   ├── Validation
   ├── Business Logic
   │
   ├──────────► PostgreSQL
   │
   ├──────────► OpenSearch
   │
   └──────────► Cloudflare R2

Infrastructure credentials must never be exposed to the browser.

User ownership must be enforced at the backend boundary.

37. Data Ownership

The backend is responsible for enforcing ownership.

For user-scoped entities:

Authenticated User
       │
       ▼
userId
       │
       ▼
Repository Query
       │
       ▼
Owned Resource

This rule applies to:

Content
Folders
Attachments
Search results
38. Source of Truth Model

The system deliberately separates authoritative and derived data.

                    SOURCE OF TRUTH
                          │
                          ▼
                     PostgreSQL
                          │
             ┌────────────┴────────────┐
             │                         │
             ▼                         ▼
        OpenSearch                 Cloudflare R2
     Search Projection             Object Storage
PostgreSQL

Authoritative relational state.

OpenSearch

Derived search projection.

Cloudflare R2

Binary object storage.

PostgreSQL stores the metadata required to locate and manage R2 objects.

39. Infrastructure Architecture

Development infrastructure uses Docker.

Host Machine
      │
      ▼
Docker Engine
      │
      ▼
Docker Compose
      │
      ├── PostgreSQL
      │
      └── Other local infrastructure

Cloud infrastructure currently includes:

Aiven PostgreSQL
Aiven OpenSearch
Cloudflare R2

The application configuration is environment-driven.

40. Environment Configuration

Environment-specific configuration must not be hardcoded.

Examples include:

Database connection
OpenSearch connection
Storage credentials
JWT configuration
API configuration

Secrets must remain outside source code.

The repository should not contain production secrets.

41. Current Infrastructure State

The current production-oriented architecture uses external managed services
where appropriate.

                        Internet
                           │
                           ▼
                     Next.js / API
                           │
          ┌────────────────┼─────────────────┐
          │                │                 │
          ▼                ▼                 ▼
   Aiven PostgreSQL   Aiven OpenSearch   Cloudflare R2

Managed services reduce operational burden while allowing the application
architecture to remain modular.

42. Scalability Strategy

The architecture is intentionally modular.

Current scaling strategy:

Application
     │
     ├── PostgreSQL
     ├── OpenSearch
     └── Object Storage

Future scaling capabilities can introduce:

Redis
Queue Workers
Background Jobs
AI Services
Vector Database
Event Processing
Monitoring

These components should be introduced only when justified by actual product
or operational requirements.

43. Future Search Architecture

The current search system uses lexical/full-text search.

Future evolution may include:

User Query
     │
     ▼
Query Understanding
     │
     ├───────────────┐
     ▼               ▼
Keyword Search    Vector Search
     │               │
     └───────┬───────┘
             ▼
       Hybrid Ranking
             │
             ▼
          Results

Possible future capabilities:

Semantic search
Vector search
Hybrid search
Embeddings
Query understanding
Advanced ranking

These are post-MVP capabilities.

44. Future AI Architecture

The architecture should eventually support:

User
 │
 ▼
AI Interface
 │
 ▼
AI Orchestration
 │
 ├── Retrieval
 │     ├── Keyword Search
 │     └── Vector Search
 │
 ├── Knowledge Graph
 │
 ├── LLM
 │
 └── Tools / Agents
 │
 ▼
Grounded Response

AI functionality must be introduced without making the LLM the source of
truth for transactional domain data.

45. Future Background Processing

Background workers may eventually handle:

File processing
OCR
Document extraction
Embedding generation
AI summaries
Notifications
Index rebuilding
Large asynchronous operations

Potential future architecture:

API
 │
 ▼
Queue
 │
 ▼
Worker
 │
 ├── Document Processing
 ├── AI Processing
 ├── Embeddings
 └── Search Indexing

Redis or another queue infrastructure should only be introduced when the
asynchronous workload justifies it.

46. Architectural Principles

Information OS follows these principles.

1. Simplicity over unnecessary complexity

Do not introduce infrastructure before it solves a real problem.

2. PostgreSQL remains the transactional source of truth

Derived systems must not replace authoritative relational state.

3. Thin Controllers

Controllers should remain transport-layer concerns.

4. Business Logic in Services

Services orchestrate application behavior.

5. Repository Encapsulation

Database access belongs behind repositories where appropriate.

6. API-First Development

Frontend behavior should consume stable backend contracts.

7. Feature-First Architecture

Business capabilities own their implementation.

8. Test Important Behavior

Tests should verify business behavior and important side effects.

9. Document Architectural Decisions

Important decisions should be recorded as ADRs.

10. Design for Evolution

Architecture should support future capabilities without premature
implementation of those capabilities.

47. Current MVP Scope

The current MVP backend foundation includes:

Authentication
Content Management
Folder Management
Attachment Management
Cloudflare R2 Storage
OpenSearch Search
Pagination
Filtering
Favorites
Archive / Restore
Content Duplication
Hierarchical Folders
API Validation
Repository Pattern
Structured Logging
Service Tests

The frontend MVP is the next major implementation phase.

48. Post-MVP Architecture

The following capabilities are intentionally deferred and must remain tracked:

Semantic Search
Vector Search
Hybrid Search
AI Summaries
AI Chat
RAG
Automatic Tagging
AI Categorization
Knowledge Graph
OCR
Document Intelligence
Background Jobs
Notifications
Team Workspaces
Collaboration
Sharing
Organizations
Advanced RBAC
Audit Logs
Version History
Integrations
AI Agents
Public API
Plugin SDK
Marketplace
Analytics
Billing
Feature Flags
Enterprise Features

Deferred features are not considered cancelled.

They belong to the post-MVP roadmap and should be implemented only after the
MVP foundation is stable.

49. Definition of Architectural Done

A significant architectural capability is considered complete when:

The implementation exists.
The architecture is documented.
Important decisions have an ADR.
API contracts are documented.
Tests cover important behavior.
Security boundaries are understood.
Failure behavior is understood.
The capability is represented in the roadmap.
Git history contains the implementation.
50. Architecture Evolution Rule

Do not redesign the architecture simply because a newer technology exists.

Architectural changes require a clear engineering reason.

Before introducing a new infrastructure component, answer:

What problem does it solve?
Why can't the current architecture solve it?
What operational cost does it introduce?
What complexity does it introduce?
How does it affect scalability?
How does it affect reliability?
How will it be tested?
How will it be documented?

Architecture should evolve through deliberate decisions rather than technology
accumulation.

51. Final Architecture Model

The current Information OS architecture can be summarized as:

                         INFORMATION OS
                                │
             ┌──────────────────┼──────────────────┐
             │                  │                  │
             ▼                  ▼                  ▼
          Frontend             API              Storage
         Next.js             NestJS              R2
             │                  │
             │          ┌───────┼────────┐
             │          │       │        │
             │          ▼       ▼        ▼
             │      PostgreSQL OpenSearch Auth
             │
             └──────────── REST API ────────────────┘

The fundamental data architecture is:

                    ┌─────────────────────┐
                    │     PostgreSQL      │
                    │   Source of Truth   │
                    └──────────┬──────────┘
                               │
               ┌───────────────┼────────────────┐
               │                                │
               ▼                                ▼
      ┌─────────────────┐              ┌──────────────────┐
      │    OpenSearch   │              │  Cloudflare R2   │
      │ Search Projection│              │  Object Storage │
      └─────────────────┘              └──────────────────┘

The application architecture is:

Next.js
   │
   ▼
REST API
   │
   ▼
NestJS Controller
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

with application services integrating derived infrastructure:

Service
   │
   ├──────────────► SearchIndexService ──────► OpenSearch
   │
   └──────────────► StorageService ──────────► Cloudflare R2

This architecture keeps Information OS simple enough for the MVP while
providing clear boundaries for future AI, search, collaboration, and
enterprise capabilities.
```
