# Content

## Purpose

Content is the central business entity of Information OS.

Every piece of knowledge created by a user is represented as Content.

Examples include:

- Note
- Bookmark
- PDF
- Image
- Audio
- AI Summary
- Flashcard

Content acts as the aggregate root for knowledge management.

---

# Owner

User

---

# Child Entities

ContentBlock

Attachment

ContentVersion

InformationTag

Future

AISummary

Reminder

SearchIndex

Comment

Share

Embedding

---

# Responsibilities

Represents a knowledge object.

Owns all editable blocks.

Tracks lifecycle.

Defines visibility.

Maintains ownership.

---

# Business Rules

A Content object:

- must have one owner
- may belong to one folder
- may have multiple blocks
- may have multiple tags
- may have multiple attachments
- may have version history
- may be archived
- may be restored
- may be permanently deleted

---

# Does NOT Contain

AI fields

Search fields

Notification fields

Reminder fields

Analytics

Permissions

Those belong to extension domains.

---

# Lifecycle

Draft

↓

Active

↓

Archived

↓

Trash

↓

Deleted

---

# Security

Only the owner (or future collaborators) may modify Content.

---

# Future Expansion

Content should support new capabilities without schema redesign.

Examples

AI

Comments

Sharing

Versioning

Semantic Search

Graph Relationships
