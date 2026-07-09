# ADR-0015 Core Domain Entity Naming

## Status

Accepted

---

## Context

Information OS needs a central business entity representing every piece of user-created knowledge.

Possible candidates considered:

- Information
- Knowledge
- Resource
- Entry
- Content

---

## Decision

The primary business entity will be named **Content**.

Content represents every knowledge object created inside Information OS.

Examples include:

- Note
- Bookmark
- PDF
- Image
- Audio
- AI Summary
- Flashcard

---

## Rationale

Content is:

- Business-oriented
- Industry standard
- Extensible
- Easy to understand
- Future-proof

This allows future features without redesigning the core domain.

---

## Consequences

Positive

- One search engine
- One permission model
- One tagging system
- One favorite system
- One audit history
- One AI integration

Negative

Content-specific metadata must be separated into extension entities rather than the Content table itself.
