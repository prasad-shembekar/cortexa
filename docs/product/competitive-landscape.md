# Information OS — Competitive Landscape

**Status:** Preliminary desk-research baseline  
**Last reviewed:** 2026-11-02

This is not a hands-on benchmark or complete procurement/security assessment. Product features, plan availability, connectors, pricing, and security terms change. Validate each capability in the current product and plan before making a commercial claim.

## Competitive framing

Information OS intersects four markets: personal knowledge management; collaborative workspaces and documentation; enterprise knowledge discovery and governance; AI research and reasoning.

## Competitor matrix

| Product | Primary category | Publicly positioned strength | Information OS learning/opportunity |
|---|---|---|---|
| Obsidian | Individual / PKM | Local Markdown notes, backlinks, graph, plugins | Cloud-managed provenance and change impact across more than notes |
| Logseq | Individual / PKM | Outliner and linked notes / graph | Evidence lineage and proactive cross-source context |
| Anytype | Individual / PKM | Structured objects and local-first orientation | Managed cloud intelligence with ownership/export controls |
| Capacities | Individual / PKM | Object-based knowledge and backlinks | Connect extracted evidence and decisions to evolving sources |
| Tana | Individual / PKM | Structured knowledge and flexible workflows | Explainable, source-grounded temporal intelligence |
| Mem | Individual / PKM | AI-assisted personal knowledge capture and retrieval | Durable evidence and decision lifecycle beyond personal recall |
| Reflect | Individual / PKM | Networked notes and AI-assisted note workflows | Traceable knowledge across source versions and decisions |
| Heptabase | Individual / research | Visual research and connected whiteboards | Track evidence changes and impact on conclusions |
| Evernote | Individual / capture | Notes, capture, organization, retrieval | Connect captured content to facts, decisions, and outcomes |
| Notion | Individual / team / enterprise | Flexible docs, databases, workspace, enterprise search | Intelligence lifecycle beyond workspace organization |
| Coda | Team / enterprise | Connected docs, tables, formulas, and actions | Persistent source-to-decision-to-outcome relationships |
| Confluence | Team / enterprise | Team documentation and knowledge base | Temporal validity and decision dependencies |
| Craft | Individual / team | Document authoring and polished workspace | Focus on information relationships and history behind documents |
| ClickUp | Team / enterprise | Project management, tasks, connected work | Connect changes in knowledge to decision consequences |
| Glean | Enterprise | Cross-app search, permission-aware answers, connectors, knowledge graph | Persistent cross-lifecycle decision memory and temporal impact |
| Guru | Team / enterprise | Verified knowledge, Knowledge Agents, quality workflows | Link verification signals to source history, conflicting claims, and decisions |
| Slite | Team / enterprise | AI knowledge base, source-connected answers, stale-doc maintenance | Connect maintenance findings to durable facts, decisions, and outcomes |
| Microsoft 365 Copilot | Enterprise | AI experiences across Microsoft 365 and connected work context | Cross-context information model beyond one productivity ecosystem |
| Dropbox Dash | Individual / team / enterprise | Search and discovery across content and connected apps | Go beyond discovery into evidence, change impact, and decision history |
| NotebookLM / Gemini Notebook | Individual / research | Source-grounded research, Q&A, citations and artifacts | Persistent cross-project knowledge history and decision lifecycle |
| Dust | Team / enterprise | Custom AI assistants and agents over company context | Durable, governed knowledge model underneath agent workflows |
| Hebbia | Enterprise / research | Complex document analysis and research workflows | Persistent cross-domain lineage from analysis to decision and outcome |
| Elastic | Developer / enterprise infrastructure | Search and retrieval infrastructure | Build an opinionated end-user intelligence product, not search infrastructure |

## Verified public capability observations

### Notion
Official Enterprise Search documentation describes answers across a workspace and connected apps, including source citations and controls to scope search. Connected search and cited answers are not differentiators by themselves.

Sources:
- https://www.notion.com/help/enterprise-search
- https://www.notion.com/product/enterprise-search

### Glean
Glean publicly describes search across connected applications, permission-aware results, contextual understanding, a company knowledge graph, and agents / APIs. Its knowledge graph documentation describes content, people, and activity as core graph pillars. Connector count and enterprise search are competitive strengths to respect.

Sources:
- https://www.glean.com/enterprise-search
- https://docs.glean.com/security/knowledge-graph
- https://developers.glean.com/

### Guru
Guru documents verification states, automated verification, knowledge agents, scheduled work, and workflows for maintaining content quality. Verification and proactive knowledge maintenance are established competitive capabilities.

Sources:
- https://www.getguru.com/features
- https://help.getguru.com/docs/verifying-and-unverifying-cards
- https://help.getguru.com/docs/intro-to-knowledge-agents

### Slite
Slite publicly describes source-connected AI answers, stale-document detection by comparing docs with activity in connected tools, and proposed updates that go through human review. A simplistic “self-maintaining knowledge base” proposition overlaps with existing offerings.

Sources:
- https://slite.com/solutions/knowledge-base
- https://develop.slite.dev/help/8asbrkQaX8aQou/Keep-your-docs-healthy

### NotebookLM / Gemini Notebook
Google help documentation describes answers grounded in selected uploaded sources and citations that navigate to supporting source passages. Source-grounded Q&A is an established capability.

Sources:
- https://support.google.com/gemininotebook/answer/16179559
- https://support.google.com/gemininotebook/answer/16262519

## Strategic differentiation matrix

| Capability | Competitive status | Information OS emphasis |
|---|---|---|
| Notes and document capture | Mature / crowded | Do not compete on capture alone |
| Semantic search and RAG | Mature / crowded | Evidence and version-aware retrieval |
| Source citations | Established | Persistent claim-to-source-to-version lineage |
| Connected application search | Strong enterprise competition | Do not lead with connector count |
| Knowledge graphs | Established | Temporal, evidence-aware relationships and downstream impact |
| Content freshness / verification | Existing offerings | Relate change to facts, conclusions, and decisions |
| Contradiction detection | Varies by product and workflow | Explicit competing claims with evidence and resolution history |
| Decision memory | Not the primary positioning of many products | Evidence → assumptions → alternatives → decision → action → outcome |
| Proactive intelligence | Existing capabilities in competitors | Cross-lifecycle relevance, impact traceability, low-noise recommendations |
| Personal + team + enterprise | Often separate product experiences | One cloud information model with segment-aware access and UX |

## Current strategic hypothesis

The strongest hypothesis is not “we have AI,” “we have a knowledge graph,” or “we detect stale docs.”

**Information OS maintains traceable, version-aware relationships between source information, claims, evidence, decisions, and outcomes — then proactively identifies when new information may change what users should believe or do.**

This is only defensible if customer experiments show users need the workflow, current products do not solve it adequately for the target use case, and our system delivers measurable accuracy at acceptable cost.

## Competitor benchmark protocol

For each shortlisted competitor, run identical tasks:
1. Import a source document and preserve source metadata.
2. Ask a question requiring multiple sources and inspect citations.
3. Change a source and test whether prior answers or knowledge update.
4. Introduce conflicting statements and inspect conflict handling.
5. Reconstruct a decision from evidence and alternatives.
6. Inspect user-level and workspace-level permissions.
7. Trigger a proactive update and measure relevance and control.
8. Export data and inspect portability.
9. Record plan limits, connector availability, security documentation, and current pricing for the intended plan.

Record evidence with date, plan, task completion, time, failure cases, and confidence. Do not infer a missing feature from marketing copy alone.

## Research gaps

- Hands-on evaluation of the 23 listed products is not complete.
- Current plan pricing and usage limits are not comprehensively verified.
- Security certifications, data residency, retention, and model-provider terms require plan-specific verification.
- The initial benchmark should shortlist 8–10 direct alternatives based on validated customer segment and workflow.
