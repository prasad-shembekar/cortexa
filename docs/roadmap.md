# Step 1 — `docs/roadmap.md`

Replace the **entire contents** of:

```text
docs/roadmap.md
```

with this:

````markdown
# Information OS — Product & Engineering Roadmap

> **Status:** Living document  
> **Purpose:** Single source of truth for product evolution, sprint progress, MVP scope, and deferred features.  
> **Last Updated:** 2026-08-22

---

# 1. Product Direction

Information OS is being built as an AI-native personal and enterprise knowledge operating system.

The long-term objective is to help users:

- Collect information
- Organize information
- Search information
- Understand information
- Connect information
- Automate information workflows
- Collaborate around knowledge
- Eventually use AI agents to work with their knowledge

The product is intentionally being developed incrementally.

The MVP focuses on establishing a strong information-management foundation before introducing advanced AI and collaboration capabilities.

---

# 2. Roadmap Principles

The roadmap follows these principles:

1. Build working software incrementally.
2. Keep PostgreSQL as the transactional source of truth.
3. Introduce specialized infrastructure only when justified.
4. Avoid premature AI and infrastructure complexity.
5. Keep architecture extensible for future capabilities.
6. Every completed feature should be tested.
7. Every major architectural decision should be documented.
8. Deferred features must be explicitly recorded and must not be forgotten.
9. MVP scope should remain focused.
10. Post-MVP development should build on the MVP foundation rather than require major rewrites.

---

# 3. Project Phases

## Phase 0 — Foundation

### Sprint 0 — Project Setup

**Status:** ✅ Completed

### Completed

- Monorepo initialized
- Next.js application initialized
- Git repository configured
- Basic project structure established
- Documentation structure established

### Key Outcomes

The project received a stable monorepo and development foundation.

---

# 4. Backend Foundation

## Sprint 1 — Core Infrastructure

**Status:** ✅ Completed

### Completed

- NestJS application
- Docker development infrastructure
- PostgreSQL
- Prisma 7
- PostgreSQL Driver Adapter
- Global validation
- CORS configuration
- API versioning
- Swagger
- Health endpoint
- Database configuration
- Initial migration workflow
- Environment configuration
- Logging / global request infrastructure

### Architectural Foundation

The backend follows:

```text
Controller
    ↓
Service
    ↓
Repository
    ↓
Prisma
    ↓
PostgreSQL
```
````

Controllers do not directly access Prisma.

---

# 5. Core Information Domain

## Sprint 2 — Information / Content Core

**Status:** ✅ Completed

### Completed

- Content CRUD
- DTO validation
- PostgreSQL persistence
- Repository pattern
- Pagination
- Search
- Filtering
- Sorting
- Error handling
- Swagger API documentation
- Service testing

### Engineering Principles Established

- Thin controllers
- Business logic in services
- DTO-driven contracts
- Repository abstraction
- Dynamic query construction
- Pagination
- Concurrent database operations
- Consistent API responses
- Production-oriented error handling

---

# 6. Enterprise Architecture

## Sprint 3 — Enterprise Architecture

**Status:** ✅ Completed

### Completed

- Feature-first backend architecture
- Repository pattern
- Global response interceptor
- Global exception filter
- Environment validation
- Logging interceptor
- API versioning
- Authentication strategy
- Content as the core domain
- ULID primary-key strategy
- Enterprise-oriented documentation
- Engineering standards
- Git strategy
- Testing strategy
- Security guidelines
- CI/CD strategy foundations

---

# 7. Authentication

## Sprint 4 — Authentication

**Status:** ✅ Completed

### Completed

- User authentication
- Login flow
- Access token generation
- Authentication guards
- Authenticated API requests
- User-specific data access
- Refresh-token architecture
- Refresh token JTI support
- Authentication documentation

### Security Principle

User-owned resources must remain isolated by authenticated user identity.

---

# 8. Folder Management

## Sprint 5 — Folder Management

**Status:** ✅ Completed

### Completed

- Folder creation
- Folder retrieval
- Folder update
- Folder deletion
- Favorite / unfavorite
- Archive / restore
- Folder hierarchy
- Root folders
- Child folders
- Folder tree
- Pagination
- Search
- Filtering
- Sorting
- Folder search indexing

### Folder Hierarchy

```text
Root Folder
    ├── Child Folder
    │      ├── Child Folder
    │      └── Child Folder
    │
    └── Child Folder
```

---

# 9. Attachment & File Storage

## Sprint 6 — Attachment & File Storage

**Status:** ✅ Completed

### Completed

- Attachment metadata
- Attachment creation
- Attachment retrieval
- Attachment update
- Attachment deletion
- Content ownership validation
- File upload
- Cloudflare R2 integration
- Storage provider abstraction
- File extension normalization
- MIME type persistence
- File size persistence
- Storage path generation
- Upload failure cleanup
- Attachment search indexing

### Storage Architecture

```text
Client
   ↓
NestJS API
   ↓
Cloudflare R2
```

Attachment metadata remains associated with the relational content model.

---

# 10. Search Engine

## Sprint 7 — OpenSearch Search Engine

**Status:** ✅ Completed

### Completed

- OpenSearch integration
- OpenSearch service
- Search index
- Search repository
- Search service
- Search controller
- Search DTO
- User-level filtering
- Entity-type filtering
- Pagination
- Full-text search
- Fuzzy matching
- Filename search
- Relevance scoring

### Current Indexed Entities

```text
CONTENT
FOLDER
ATTACHMENT
```

### Search Architecture

```text
                    ┌─────────────────┐
                    │   PostgreSQL    │
                    │ Source of Truth │
                    └────────┬────────┘
                             │
                             │ Index
                             ▼
                    ┌─────────────────┐
                    │   OpenSearch    │
                    │  Search Index   │
                    └─────────────────┘
```

PostgreSQL remains the source of truth.

OpenSearch contains derived searchable data.

---

# 11. Search Synchronization

## Sprint 8 — Search Integration

**Status:** ✅ Completed

### Completed

Content mutations synchronize the search index.

### Content

```text
Create
   ↓
PostgreSQL
   ↓
OpenSearch Index
```

```text
Update
   ↓
PostgreSQL
   ↓
OpenSearch Re-index
```

```text
Delete
   ↓
PostgreSQL
   ↓
OpenSearch Delete
```

The same synchronization approach is used for:

- Content
- Folder
- Attachment

### Important Architectural Principle

Search data is derived data.

The relational database remains the authoritative source.

---

# 12. Backend Testing

## Sprint 9 — Backend Testing

**Status:** ✅ Completed

### Current Test Coverage

```text
Test Suites: 4
Tests:       28
Passed:      28
Failed:      0
```

### Tested Services

```text
ContentService
AttachmentService
FolderService
SearchService
```

### Important Tested Behaviors

- Creation
- Updates
- Deletion
- Archive
- Restore
- Favorite
- Move
- Duplicate
- Search behavior
- Search indexing side effects
- Search index deletion side effects
- Attachment indexing
- Folder indexing

---

# 13. Frontend MVP

## Sprint 10 — Frontend Application

**Status:** ✅ Implemented on main

### Implemented

- Application shell and responsive sidebar
- Authentication UI and guarded routes
- Dashboard and information library
- Content create, update, favorite, archive and restore flows
- Folder management and hierarchy navigation
- Content detail and block editor
- Attachment upload, deletion and processing status
- Trash and restore experience
- Tag management UI
- Loading, empty and error states
- Accessibility smoke coverage

### Frontend Architecture

- Next.js App Router
- React and TypeScript
- API-first communication through a shared API client
- Reusable feature components
- Responsive layouts and accessible controls

---

# 14. AI Knowledge Experience & Full-Stack Integration

## Sprint 11 — AI Knowledge Experience

**Status:** 🔄 Current milestone

### Backend capabilities already available

- Authenticated unified search API
- OpenSearch lexical retrieval
- pgvector semantic retrieval
- Reciprocal-rank fusion for hybrid search
- Lexical fallback when semantic retrieval is unavailable
- Authenticated RAG knowledge assistant
- Tenant/user-scoped retrieval
- Bounded provider requests and response sizes
- Source citation metadata
- Document extraction and chunk indexing pipeline

### This milestone delivers

- Dedicated global search experience using the unified search API
- Search across content, folders and attachments
- Entity-type filtering and pagination
- Search result deep links to the corresponding content
- Dedicated knowledge assistant experience
- Question submission with loading, empty and error states
- Grounded answers with source excerpts and citation links
- Sidebar navigation to Search and Knowledge Assistant
- Full-stack verification of authenticated API flows
- Updated product roadmap and architecture documentation

### Acceptance criteria

- Search requests use the authenticated shared API client
- Search results remain scoped to the authenticated user by backend authorization
- Assistant answers display returned citations and do not fabricate source links
- Missing AI provider configuration is presented as a recoverable UI error
- Search and assistant pages are responsive and keyboard accessible
- Typecheck, lint, build, browser smoke and accessibility checks pass

---

## Sprint 12 — MVP Integration Verification

**Status:** ⬜ Planned

### Verification

- Authentication and refresh-session behavior
- Content CRUD
- Folder CRUD and hierarchy
- Attachment upload and processing
- Unified hybrid search
- Knowledge assistant and citations
- Pagination and filtering
- Favorites
- Archive / restore
- Move and duplicate
- User isolation
- Error, loading and empty states
- Browser-level end-to-end journeys

---

# 15. Production Readiness

## Sprint 13 — Deployment

**Status:** ⬜ Planned

### Planned

- Production deployment configuration
- Environment configuration
- Database deployment
- OpenSearch deployment
- Object storage configuration
- API deployment
- Frontend deployment
- Health checks
- Production logging
- Environment verification

---

# 16. Production Hardening

## Sprint 14 — Production Hardening

**Status:** ⬜ Planned

### Planned

- Security review
- Authentication review
- Authorization review
- Input validation review
- Rate limiting
- Error handling review
- Logging review
- Search security review
- Storage security review
- Database indexing review
- API performance review
- Frontend performance review
- Dependency review
- Configuration review
- Production failure scenarios

---

# 17. MVP Release

## Sprint 15 — MVP Release

**Status:** ⬜ Planned

### MVP Definition

The MVP is considered complete when the following end-to-end flow works reliably:

```text
User
  ↓
Login
  ↓
Information OS
  ↓
Create Content
  ↓
Organize into Folders
  ↓
Upload Attachments
  ↓
Search Information
  ↓
Update / Favorite / Archive / Move
  ↓
Reliable persistence
```

### MVP Quality Gates

- Backend tests passing
- Frontend tests passing
- Production build passing
- Database migrations verified
- Search verified
- File storage verified
- Authentication verified
- User isolation verified
- API documentation verified
- Critical errors handled
- Documentation updated
- Git changes committed
- Git changes pushed
- Release tagged

---

# 18. Post-MVP Feature Register

> **Important:** Features in this section are intentionally deferred from MVP.
> They are not cancelled.
> They must remain tracked until implemented or explicitly removed through a documented product decision.

---

## 18.1 Advanced Search

### Implemented

- Semantic search foundation
- Vector retrieval with pgvector
- Hybrid lexical and semantic search
- Reciprocal-rank fusion
- User-scoped retrieval
- Lexical fallback
- Unified authenticated search API

### Remaining

- Search suggestions
- Search history
- Search analytics
- Faceted search
- Advanced relevance tuning

---

# 19. AI & Knowledge Intelligence

### Implemented

- Embedding provider abstraction
- Transactional embedding outbox and worker
- Retry, dead-letter and replay handling
- Semantic retrieval
- RAG knowledge assistant API
- Source citation metadata
- Prompt-injection defensive instructions for retrieved content
- Bounded provider calls and output validation

### Current milestone

- Search experience in the web application
- Knowledge assistant interface
- Citation display and source navigation

### Future

- AI summaries
- AI-powered categorization
- Automatic tagging
- Knowledge graph
- AI memory
- Research assistant workflows
- AI agents and workflow automation

---

# 20. Document Intelligence

## Deferred

- PDF text extraction
- OCR
- Document parsing
- Automatic metadata extraction
- Thumbnail generation
- Preview generation
- Document classification
- File content indexing
- Image understanding
- Document intelligence pipeline

---

# 21. Collaboration

## Deferred

- Team workspaces
- Shared folders
- Shared content
- Collaboration
- Comments
- Mentions
- Team activity
- Organization support
- Workspace-level permissions
- Advanced RBAC
- Enterprise permissions

---

# 22. Versioning & Auditability

## Deferred

- Content version history
- Attachment version history
- Restore previous versions
- Audit logs
- Change history
- User activity history
- Administrative audit trails

---

# 23. Notifications & Background Processing

## Deferred

- Background jobs
- Job queues
- Scheduled processing
- Email notifications
- In-app notifications
- Push notifications
- Async AI processing
- File processing workers
- Search indexing workers

---

# 24. Integrations

## Deferred

- External content sources
- Cloud storage integrations
- Browser integrations
- Email integrations
- Calendar integrations
- GitHub integration
- Productivity tool integrations
- Import pipelines
- Export pipelines
- Webhooks

---

# 25. Platform

## Deferred

- Public API
- API keys
- Developer platform
- Plugin SDK
- Plugin ecosystem
- Marketplace
- Developer portal
- Third-party extensions

---

# 26. SaaS & Enterprise

## Deferred

- Organizations
- Multi-workspace architecture
- Advanced RBAC
- Enterprise SSO
- Enterprise audit logs
- Feature flags
- Tenant administration
- Usage analytics
- Billing
- Subscription management
- Enterprise compliance features
- Organization-level settings

---

# 27. Analytics

## Deferred

- Usage analytics
- Search analytics
- Content analytics
- User behavior analytics
- System metrics
- Product analytics
- Administrative dashboards

---

# 28. AI-Native Long-Term Architecture

The long-term system is expected to evolve toward:

```text
                         ┌──────────────────────┐
                         │      Frontend        │
                         │       Next.js        │
                         └──────────┬───────────┘
                                    │
                                    ▼
                         ┌──────────────────────┐
                         │       NestJS         │
                         │       REST API       │
                         └──────────┬───────────┘
                                    │
              ┌─────────────────────┼─────────────────────┐
              │                     │                     │
              ▼                     ▼                     ▼
       ┌─────────────┐       ┌─────────────┐       ┌─────────────┐
       │ PostgreSQL  │       │ OpenSearch  │       │ Cloudflare  │
       │ Source of  │       │   Search    │       │     R2      │
       │   Truth    │       │   Index     │       │   Storage   │
       └─────────────┘       └─────────────┘       └─────────────┘
              │
              │
              ▼
       ┌─────────────┐
       │ Future AI   │
       │   Layer     │
       └──────┬──────┘
              │
       ┌──────┼────────┬────────────┐
       ▼      ▼        ▼            ▼
      RAG   Agents  Knowledge   Automation
                    Graph
```

The AI layer will be introduced progressively after the core information platform is stable.

---

# 29. Long-Term Product Evolution

The product is expected to evolve through the following broad stages:

## Stage 1 — Information Management

- Notes
- Articles
- Bookmarks
- Links
- Files
- Folders
- Search

**Current focus**

---

## Stage 2 — Intelligent Information

- Semantic search
- AI summaries
- AI categorization
- Automatic tagging
- AI chat
- RAG

**Post-MVP**

---

## Stage 3 — Connected Knowledge

- Knowledge graph
- Relationships
- Cross-source connections
- Knowledge discovery

**Future**

---

## Stage 4 — Collaborative Knowledge

- Teams
- Workspaces
- Organizations
- Permissions
- Shared knowledge

**Future**

---

## Stage 5 — AI Agents

- Research assistant
- Coding assistant
- Personal memory assistant
- Workflow automation
- Autonomous knowledge workflows

**Future**

---

## Stage 6 — Platform

- Public API
- Plugin SDK
- Marketplace
- Enterprise platform
- Developer ecosystem

**Long-term**

---

# 30. Current Status Summary

| Area                   | Status       |
| ---------------------- | ------------ |
| Monorepo               | ✅           |
| Next.js foundation     | ✅           |
| NestJS foundation      | ✅           |
| PostgreSQL             | ✅           |
| Prisma 7               | ✅           |
| Docker                 | ✅           |
| Repository Pattern     | ✅           |
| Authentication         | ✅           |
| Content                | ✅           |
| Folders                | ✅           |
| Folder hierarchy       | ✅           |
| Attachments            | ✅           |
| Cloudflare R2          | ✅           |
| OpenSearch             | ✅           |
| Search API             | ✅           |
| Search pagination      | ✅           |
| Search filtering       | ✅           |
| Search indexing        | ✅           |
| Search synchronization | ✅           |
| Backend service tests  | ✅           |
| Frontend MVP           | 🔄           |
| Full-stack integration | ⬜           |
| Production hardening   | ⬜           |
| MVP release            | ⬜           |
| AI / RAG               | ⬜ Post-MVP  |
| Vector Search          | ⬜ Post-MVP  |
| Knowledge Graph        | ⬜ Post-MVP  |
| Collaboration          | ⬜ Post-MVP  |
| AI Agents              | ⬜ Long-term |
| Public API             | ⬜ Long-term |
| Plugin Ecosystem       | ⬜ Long-term |

---

# 31. Definition of Roadmap Completion

A roadmap item is not considered complete merely because code exists.

A feature should be considered complete when:

```text
Design
   ↓
Implementation
   ↓
Validation
   ↓
Tests
   ↓
Documentation
   ↓
Integration Verification
   ↓
Git Commit
   ↓
Git Push
```

For production features:

```text
Implementation
   ↓
Tests
   ↓
Build
   ↓
Security Review
   ↓
Deployment Verification
   ↓
Documentation
   ↓
Release
```

---

# 32. Roadmap Governance

This roadmap is a living engineering document.

When a significant feature is:

- Added
- Completed
- Deferred
- Removed
- Re-scoped
- Replaced

the roadmap must be updated.

Major architectural decisions should also receive an ADR.

Deferred features must not be removed silently.

If a deferred feature is eventually cancelled, the cancellation should be explicitly documented with the reason.

---

# 33. Current Development Focus

> **Current Phase: Frontend MVP**

Backend foundation is sufficiently mature to begin the frontend application.

The immediate sequence is:

```text
Documentation Reconciliation
        ↓
Frontend Architecture
        ↓
UI/UX Design System
        ↓
Frontend App Shell
        ↓
Authentication UI
        ↓
Content UI
        ↓
Folder UI
        ↓
Attachment UI
        ↓
Search UI
        ↓
Full API Integration
        ↓
MVP Hardening
        ↓
MVP Release
```

---

# 34. Guiding Principle

Information OS should continue to follow the original product philosophy:

> **Simplicity over complexity.**
> **Structure over chaos.**
> **Automation over repetition.**
> **Clarity over information overload.**
> **Build systems that scale.**

The MVP establishes the foundation.

Post-MVP capabilities should make the system increasingly intelligent without compromising the simplicity, maintainability, and reliability of the core platform.

```

```
