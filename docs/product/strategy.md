# Information OS — Product Strategy

**Status:** Phase 0 strategic baseline  
**Last reviewed:** 2026-11-02

## Executive strategy

Information OS is a cloud-first, proactive information intelligence platform for individuals, professional teams, and enterprise organizations.

**Working positioning:** Transform fragmented information into connected, traceable, evolving knowledge — and help people understand what changed, what matters, and what to do next.

**Product thesis:** Connect information to its source evidence, history, relationships, decisions, and outcomes. Do not position the product as merely a notes app, document manager, enterprise search engine, or chat wrapper. This is a hypothesis to validate, not a claim of category ownership or exclusive competitor capability.

## Locked strategic decisions

| Dimension | Decision | Implication |
|---|---|---|
| Customer scope | Individuals, teams, and enterprises | One shared platform and information model, with differentiated experiences and entitlements |
| Information ownership | Cloud-first | Managed canonical cloud store, synchronization, processing, backup, export, and deletion |
| Deployment | Cloud SaaS | Managed multi-tenant service; no self-hosted deployment commitment |
| Intelligence behavior | Proactive | Detect changes, conflicts, staleness, gaps, and opportunities; recommend actions |
| Execution policy | Human-controlled | Consequential external actions require explicit authorization and policy checks |
| Application architecture | Modular monolith plus dedicated workers | Avoid premature microservices |

## Vision, mission, promise

- **Vision:** Make information understandable, trustworthy, connected, and actionable.
- **Mission:** Transform fragmented information into continuously evolving intelligence.
- **Promise:** Know what you know, understand why it matters, and act with context.
- **Category:** Information Intelligence Platform.

## Customer segments and jobs-to-be-done

### Individuals
- Capture and retrieve personal information across documents, notes, links, and research.
- Understand and connect information across learning and personal projects.
- Preserve evidence and context over time.
- Receive useful alerts when important knowledge changes.

### Professional teams
- Preserve project context across documents, discussions, and decisions.
- Reduce repeated research and repeated questions.
- Understand when changed information affects previous decisions.
- Assign owners and follow through on approved actions.

### Enterprise organizations
- Discover authorized knowledge across organizational sources.
- Govern the lifecycle and quality of important information.
- Maintain auditable decision context and access controls.
- Manage retention, identity, integrations, and administrative policies.

The platform supports all three segments, but acquisition and packaging can be staged. “All customers” does not mean every workflow or enterprise control must ship simultaneously.

## Initial use-case portfolio

1. Personal Intelligence Vault — capture, organize, search, and connect personal information.
2. Research Intelligence — synthesize selected sources and preserve claim-level evidence.
3. Document Intelligence — extract, normalize, version, and compare supported documents.
4. Project Intelligence — connect project sources, knowledge, decisions, and follow-up.
5. Knowledge Health Monitoring — identify stale, conflicting, or missing information.
6. Decision Intelligence — preserve evidence, alternatives, rationale, approvals, actions, and outcomes.

## Product pillars

### P1. Persistent provenance
Trace important facts and generated claims to source objects, versions, passages, processing runs, and timestamps. Distinguish extracted facts, user assertions, and model inferences.

### P2. Temporal intelligence
Preserve document and knowledge history, detect meaningful changes, and identify potentially affected facts, answers, and decisions.

### P3. Contradiction and uncertainty handling
Represent competing claims and their evidence. Do not silently merge contradictions. Confidence must be calibrated against evidence and evaluation data; model self-reported confidence is insufficient.

### P4. Decision memory
Connect problem, evidence, assumptions, alternatives, decision, owner, approval, action, and outcome.

### P5. Proactive intelligence
Use events, deterministic rules, scheduled analysis, and targeted AI reasoning to surface useful insights. Optimize for relevance and low alert burden, not notification volume.

### P6. Secure information control
Enforce authorization across application APIs, storage, search, embeddings, workers, notifications, and actions. Provide export, deletion, and retention controls.

## Experience principles

- Make evidence and source history inspectable.
- Keep the interface approachable; hide infrastructure complexity.
- Explain why an insight was surfaced and what evidence supports it.
- Let users tune notification frequency and scope.
- Make recommendation, approval, and execution distinct states.
- Never imply AI-generated information is verified merely because it is fluent.
- Support export and user control despite cloud-first storage.

## Product boundaries

**In scope:** cloud-managed canonical information store; personal, team, and enterprise experiences; source ingestion; provenance-aware retrieval; knowledge relationships; version history; change detection; evidence-backed insights; decision records; human-approved actions and audit history.

**Not a launch commitment:** self-hosted deployment; unrestricted autonomous agents; guaranteed correctness of AI claims; every possible connector; dedicated graph or vector infrastructure before workload evidence; certifications or compliance claims before independent assessment.

## Positioning and messaging

**Primary message:** An evolving intelligence layer for human knowledge.

**Supporting message:** Information OS connects what you know to where it came from, how it changed, which decisions depend on it, and what may need attention.

Avoid claims such as “the first,” “the only,” “fully autonomous,” “always correct,” or “unique” unless supported by independent evidence.

## Business model hypotheses

Potential packages:
- Personal: individual workspace, capture, document intelligence, retrieval, and personal insights.
- Team: shared workspaces, collaboration, decision memory, roles, and team intelligence.
- Enterprise: organization administration, SSO, governance, audit, retention, policy controls, and integrations.

Potential pricing dimensions include seats, storage, processing volume, connected sources, and proactive analysis usage. Pricing and willingness-to-pay are unvalidated. Establish infrastructure cost per active user, per processed document, and per useful insight before final pricing.

## North-star and supporting metrics

North-star candidate: **weekly active users/workspaces that successfully verify or act on a useful information insight**.

Supporting metrics: time to first useful answer; retrieval success; evidence coverage; claim-level verification; change-detection precision and recall; downstream impact accuracy; useful-alert and dismissal rates; decision reconstruction completeness; decision-to-action conversion; retention by segment; cost per useful insight; security, privacy, and reliability incidents.

Targets must be set after baseline measurement and customer discovery.

## Strategic risks

| Risk | Mitigation |
|---|---|
| Becoming another notes/wiki product | Prioritize provenance, temporal impact, and decision memory |
| Competing feature-for-feature with enterprise search | Focus on cross-lifecycle context and decision outcomes |
| Proactive alerts become noisy | Relevance thresholds, deduplication, digests, user controls, feedback |
| AI hallucinates or overstates certainty | Evidence requirements, conflict handling, evaluation, abstention |
| Multi-tenant leakage | End-to-end authorization and negative isolation tests |
| Cost grows with background analysis | Event filtering, bounded jobs, model routing, budgets and quotas |
| All segments create scope explosion | Shared platform, segment-specific experiences and staged distribution |

## Decision log

| Decision | Status |
|---|---|
| Support individuals, teams, and enterprises | Approved |
| Cloud-first information ownership | Approved |
| Cloud SaaS deployment | Approved |
| Proactive intelligence behavior | Approved |
| Human approval for consequential actions | Recommended safety default |
| Modular monolith with dedicated workers | Recommended architecture |
| PostgreSQL canonical store | Recommended architecture |
| pgvector before a dedicated vector service | Evaluation default, subject to benchmark |
| Search topology and index selection | Benchmark and cost decision pending |

## Open validation questions

- Which initial workflow produces the strongest repeat usage in each segment?
- Which user problems are painful and frequent enough to justify paid adoption?
- What is the minimum useful proactive signal, and what alert burden is acceptable?
- Can we reliably identify downstream decision impact with evidence?
- What data residency, retention, identity, and audit requirements do target enterprises require?
- Which connectors are essential for initial design partners?
