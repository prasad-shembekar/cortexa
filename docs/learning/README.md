# CTO Learning Library

A practical learning library for understanding how to design, build, secure and operate Information OS as a production SaaS.

The notes are written for progressive learning: start with the plain-English explanation, follow the architecture, inspect the trade-offs, then apply the idea to Information OS.

## Phase 5 — Document Intelligence

See [CTO Learning — Phase 5: Document Intelligence](./cto-phase-5-document-intelligence.md) for the ingestion pipeline, queue reliability, extraction boundaries, OCR adapter contract and operational decisions.

## How to use this library

For each topic:

1. Read the **plain-English idea** first.
2. Trace the **request or data flow**.
3. Understand the **failure modes** and security implications.
4. Compare the **trade-offs** before choosing a design.
5. Complete the **CTO questions** without looking at the answers.
6. Connect the concept to the repository only when the relevant implementation phase begins.

These notes teach concepts and proposed architecture. They do not claim that every described component is already implemented in the repository.

## Learning paths

| Path | What you will learn | Notes |
|---|---|---|
| Security architecture | Authentication, authorization, tenant isolation, BOLA, defense in depth | [01 — Security Architecture](./01-security-architecture.md) |
| Distributed systems | Consistency, outbox, queues, idempotency, ordering, concurrency | [02 — Distributed Systems](./02-distributed-systems.md) |
| Real-time collaboration | WebSockets, OT, CRDTs, presence, revocation, recovery | [03 — Collaborative Systems](./03-collaborative-systems.md) |
| Testing and quality | Test strategy, integration, CI/CD and release confidence | [Phase 3 — Testing Foundation](./cto-phase-3-testing.md) |
| Core product workflows | Content aggregates, block editing, ownership, ordering, error recovery and release evidence | [Phase 4 — Core Product Completeness](./cto-phase-4-core-product.md) |
| Product strategy and architecture | Positioning, competition, USP validation, cloud SaaS, tenant isolation, provenance and proactive intelligence | [Phase 0 — Product Strategy & Architecture](./cto-phase-0-product-strategy.md) |

## Recommended learning sequence

```text
Identity
  |
  v
Authorization
  |
  v
Tenant isolation
  |
  v
Secure data access (DB, search, storage, cache)
  |
  v
Distributed consistency and reliable events
  |
  v
Concurrency control
  |
  v
Real-time collaboration
  |
  v
Cloud, DevOps, SRE and production operations
```

## Our learning standard

Every major product phase should have two outcomes:

- **Product outcome:** a working, tested and maintainable product capability.
- **CTO outcome:** the ability to explain the business need, architecture, alternatives, failure modes, security implications, operational cost and evidence required for release.

Prefer simple, proven designs. Do not introduce a technology just because it is popular. Start with the smallest architecture that satisfies the product's actual requirements, and evolve it when evidence justifies the complexity.

## Status and accuracy

- These are educational notes, not implementation specifications.
- Code snippets are illustrative unless explicitly identified as repository code.
- Technology choices are proposals to evaluate, not commitments.
- Verify current repository behavior and tests before claiming a control exists.
- Revisit notes when product requirements or architecture decisions change.
