# Phase 0 — Product Strategy & Architecture: CTO Learning Guide

This guide teaches the reasoning behind the Information OS product and architecture decisions. It is educational material; it does not assert that the target design is implemented.

## Learning outcomes

By the end of this phase, be able to:
- Explain why product strategy must precede feature expansion.
- Distinguish customer segments, jobs-to-be-done, use cases, positioning, and a validated USP.
- Explain why citations, RAG, knowledge graphs, and stale-document detection are not unique by themselves.
- Model tenants, workspaces, memberships, resources, and authorization boundaries.
- Explain provenance, temporal validity, recorded time, claims, evidence, decisions, and outcomes.
- Design event-driven proactive intelligence without uncontrolled autonomous agents.
- Compare modular monoliths, workers, queues, search engines, vector retrieval, and graph modeling.
- Define evidence-based production launch gates.

## Study sequence

### 1. Product strategy
Read the product strategy document. Understand:
- Product category vs feature list.
- Customer segment vs initial go-to-market focus.
- Job-to-be-done and workflow frequency.
- Product promise and strategic non-goals.
- North-star metric and supporting metrics.

**Checkpoint 1:** Why is “we use RAG and a knowledge graph” a weak USP?

Expected reasoning: these are implementation capabilities available to competitors. A USP must describe a customer outcome and prove a differentiated advantage.

### 2. Competitive strategy
Read the competitive landscape. For each competitor, separate:
- Verified public capability.
- Marketing claim.
- Your inference.
- Unknown capability requiring hands-on testing.

**Checkpoint 2:** Why must we not claim that Information OS uniquely detects stale knowledge?

Expected reasoning: Guru and Slite publicly describe automated verification and stale-content maintenance. The differentiation must be validated at the workflow and outcome level.

### 3. Domain modeling
Read the target architecture. Learn the distinction between:
- Tenant: ownership, policy, billing, and security boundary.
- Workspace: a personal or shared work context.
- Document: stable logical identity.
- Document version: immutable source revision.
- Claim: source-attributed statement.
- Evidence: precise source/version/location supporting a claim.
- Fact: a modeled proposition.
- Insight: a candidate finding.
- Decision: a recorded choice with rationale.
- Action: approved follow-up.
- Outcome: observed result.

**Checkpoint 3:** Why is userId ownership on every existing record not the same as a full organization/workspace authorization model?

Expected reasoning: user ownership supports personal isolation, but collaboration needs memberships, roles, resource-level grants, tenant boundaries, revocation, and policy propagation across every data path.

### 4. Temporal intelligence
Understand valid time and recorded time.

- Valid time: when the modeled fact is true in the real world.
- Recorded time: when Information OS learned or stored it.

**Checkpoint 4:** A policy becomes effective on 1 January but is uploaded on 10 January. Why must both dates be stored?

Expected reasoning: users need to distinguish when the policy applied from when the platform learned about it. Otherwise historical answers and decision timelines can be wrong.

### 5. Proactive intelligence
Study the event-driven pipeline:
1. Domain event or scheduled trigger.
2. Deterministic change detection.
3. Deduplication and relevance filtering.
4. Authorization-scoped context retrieval.
5. Temporal/rule analysis.
6. Targeted AI reasoning if required.
7. Evidence and uncertainty validation.
8. Policy and priority evaluation.
9. Insight and notification.
10. Human approval for consequential action.
11. Audit and outcome tracking.

**Checkpoint 5:** Why should we not run an LLM over every document continuously?

Expected reasoning: it creates unnecessary cost, latency, noise, privacy exposure, and unpredictable behavior. Events and deterministic filters narrow the candidate set before expensive reasoning.

### 6. Cloud SaaS security
Study tenant isolation across:
- API and database.
- Object storage and signed URLs.
- Search and vector indexes.
- Caches.
- Queue payloads and worker identities.
- AI model context.
- Notifications and integrations.
- Export and deletion.

**Checkpoint 6:** Why is filtering unauthorized search results after an LLM has already received them too late?

Expected reasoning: the data has already crossed the authorization boundary into model context. Authorization must constrain retrieval before content is supplied to the model.

### 7. Architecture trade-offs
Understand why the current recommendation is:
- PostgreSQL as canonical source of truth.
- Modular NestJS monolith for domain logic.
- Separate workers for asynchronous processing.
- Redis/BullMQ for bounded background jobs.
- OpenSearch for lexical search where justified.
- pgvector as an initial vector-retrieval candidate.
- No dedicated graph database, Kafka, or Kubernetes until workload evidence requires it.

**Checkpoint 7:** What evidence would justify extracting a module into a microservice?

Expected reasoning: independently scaling workload, clear domain ownership, deployment/reliability isolation, team autonomy, or operational constraints that outweigh distributed-system complexity.

## Practical assignment

Draw the lifecycle for one source document:
- Upload and authorization.
- Original storage and version record.
- Extraction and chunking.
- Claim/fact extraction.
- Evidence links.
- Search indexing.
- Source update and version diff.
- Affected decision detection.
- Insight review.
- Approved action and outcome.

For every step, identify the source of truth, tenant boundary, retry behavior, failure mode, audit event, and test required.

## Learning standard

Do not memorize component names. Explain the business problem, data flow, failure modes, security boundaries, trade-offs, cost, and evidence required to claim the capability is production-ready.
