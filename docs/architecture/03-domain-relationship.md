# Domain Relationship Model

## Purpose

This document defines how every business entity relates to another entity.

The purpose is to validate the business model before designing the database.

---

# Core Relationship

```text
                            User
                             │
       ┌─────────────────────┼───────────────────────┐
       │                     │                       │
       ▼                     ▼                       ▼
    Folder                Content               Settings
       │                     │
       │        ┌────────────┼───────────────┐
       │        │            │               │
       ▼        ▼            ▼               ▼
 ChildFolder ContentBlock Attachment ContentVersion
                     │
                     ▼
               InformationTag
                     │
                     ▼
                    Tag

──────────────────────────────────────────────────────

Future

Content
    │
    ├──────── AISummary
    ├──────── SearchIndex
    ├──────── Reminder
    ├──────── Activity
    ├──────── Comment
    ├──────── Share
    ├──────── Notification
    └──────── Embedding
```

---

# Aggregate Roots

Identity Domain

- User

Knowledge Domain

- Content
- Folder

Settings Domain

- Settings

Future Domains

- Workspace
- Chat

---

# Ownership

Everything belongs to a User.

Nothing should exist without an owner.

---

# Extension Strategy

Core entities remain stable.

Future features extend the model through new entities.

The Content entity should rarely require modification.

---

# Database Philosophy

Information OS follows a composition-first architecture.

Instead of adding new columns to Content,

new business capabilities are represented by new entities.

Example

Content

↓

ContentBlock

↓

Attachment

↓

AISummary

↓

Reminder

↓

SearchIndex

instead of

Content

- aiSummary

- reminder

- search

- attachment

- ...
