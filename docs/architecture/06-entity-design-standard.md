# Entity Design Standard

## Purpose

This document defines the standard blueprint followed by every database entity in Information OS.

Consistency across entities improves readability, maintainability, scalability and developer experience.

---

# Entity Structure

Every entity consists of five sections.

Identity

Ownership

Business Data

Lifecycle

Relationships

---

# 1. Identity

Every entity must contain

- id

Identifiers are globally unique using ULID.

---

# 2. Ownership

Every user-owned entity must define its owner.

Examples

ownerId

contentId

folderId

The owner defines security boundaries.

---

# 3. Business Data

Contains information unique to that entity.

Examples

title

name

description

data

metadata

---

# 4. Lifecycle

Every entity should define

createdAt

updatedAt

deletedAt (optional)

---

# 5. Relationships

Relationships should remain explicit.

Never duplicate relationship information.

---

# Naming Rules

Primary Key

id

Foreign Keys

ownerId

contentId

folderId

attachmentId

tagId

Never abbreviate.

---

# Audit Rules

Every aggregate root stores

createdAt

updatedAt

deletedAt

Future

createdBy

updatedBy

---

# Extension Rule

Stable entities should rarely gain new columns.

Future capabilities should extend the model using additional entities.

---

# Consistency Rule

Every entity follows the same layout.

Identity

↓

Ownership

↓

Business

↓

Lifecycle

↓

Relationships
