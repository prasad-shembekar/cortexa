# Entity Catalog V1

## Purpose

The Entity Catalog defines every business entity in Information OS.

It is the single source of truth for:

- Business concepts
- Ownership
- Relationships
- Lifecycle
- Future extensibility

Unlike the database schema, this document focuses on **business meaning**, not implementation.

---

# Core Domain

These entities define the heart of Information OS.

| Entity      | Purpose                                                                 | Owner       | Aggregate Root | Planned Sprint |
| ----------- | ----------------------------------------------------------------------- | ----------- | -------------- | -------------- |
| User        | Represents an account in Information OS                                 | System      | ✅             | Sprint 4       |
| Information | Universal knowledge object (notes, bookmarks, PDFs, AI summaries, etc.) | User        | ✅             | Sprint 1       |
| Folder      | Organizes information hierarchically                                    | User        | ✅             | Sprint 5       |
| Tag         | Categorizes information                                                 | User        | ❌             | Sprint 5       |
| Attachment  | Stores files associated with information                                | Information | ❌             | Sprint 9       |

---

# Information Types

Information is the universal knowledge object.

Different content types are represented through the `type` field.

| Type       | Description                     |
| ---------- | ------------------------------- |
| NOTE       | Plain text note                 |
| ARTICLE    | Long-form content               |
| BOOKMARK   | Saved URL                       |
| LINK       | External reference              |
| PDF        | PDF document                    |
| IMAGE      | Image reference                 |
| VIDEO      | Video reference                 |
| AUDIO      | Voice note                      |
| AI_SUMMARY | AI-generated summary            |
| FLASHCARD  | AI-generated flashcard (Future) |

---

# Supporting Domain

| Entity             | Purpose                                               |
| ------------------ | ----------------------------------------------------- |
| Favorite           | User bookmarks important information                  |
| InformationTag     | Many-to-many relationship between Information and Tag |
| InformationVersion | Stores edit history                                   |
| Activity           | Records important actions                             |

---

# AI Domain

| Entity    | Purpose                 |
| --------- | ----------------------- |
| Chat      | AI conversation         |
| Prompt    | User prompt history     |
| AISummary | Generated summaries     |
| Embedding | Semantic search vectors |

---

# Productivity Domain

| Entity       | Purpose                     |
| ------------ | --------------------------- |
| Reminder     | Time-based reminders        |
| Notification | User notifications          |
| Recent       | Recently opened information |

---

# Search Domain

| Entity        | Purpose                         |
| ------------- | ------------------------------- |
| SearchIndex   | Optimized search representation |
| SearchHistory | User search history             |
| SavedSearch   | Saved search queries            |

---

# Collaboration Domain (Future)

| Entity     | Purpose                   |
| ---------- | ------------------------- |
| Workspace  | Shared space              |
| Member     | Workspace membership      |
| Invitation | Invite users              |
| Comment    | Discussion on information |
| Share      | Shared access             |

---

# Architectural Decision

Information is the central business entity.

Instead of creating separate tables for Notes, PDFs, Bookmarks, Images, Videos, and AI Summaries, Information OS models them as different types of a single Information entity.

This enables:

- One search engine
- One permission system
- One tagging system
- One favorite system
- One audit/history system
- One AI integration model

The platform grows by introducing new Information types and extension entities rather than redesigning the core schema.

---

# Guiding Principle

> Stable entities should rarely change.
>
> New capabilities should primarily be introduced through new entities and relationships.
