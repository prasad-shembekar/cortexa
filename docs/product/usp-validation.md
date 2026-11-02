# Information OS — USP Validation Framework

**Status:** Hypothesis and experiment plan  
**Last reviewed:** 2026-11-02

## Objective

Determine whether Information OS solves a frequent, expensive, underserved customer problem and whether the proposed differentiation is measurably better than existing alternatives. A capability is not a USP merely because it is technically interesting or implementable.

## Primary hypotheses

| ID | Hypothesis | Problem | Evidence required |
|---|---|---|---|
| H1 | Persistent provenance increases trust and verification efficiency | Users cannot easily verify AI answers or extracted facts | Users trace claims to correct source versions and passages |
| H2 | Temporal intelligence reduces decisions based on stale information | Changes do not reliably propagate to dependent knowledge | Relevant changes and affected decisions are identified accurately |
| H3 | Explicit contradiction handling reduces research mistakes | Conflicting source claims are silently mixed or missed | Competing claims and evidence are surfaced without false resolution |
| H4 | Decision memory reduces repeated analysis | Rationale and assumptions are lost after decisions | Users reconstruct rationale, alternatives, and outcomes faster |
| H5 | Proactive intelligence creates recurring value | Users manually revisit sources and search for changes | Useful insights cause verified follow-up with tolerable alert burden |
| H6 | One information model serves multiple segments | Personal, team, and enterprise knowledge is fragmented | Workflows remain usable while access boundaries are preserved |

## Customer discovery

Interview distinct groups:
- Individuals who regularly research, learn, or manage large amounts of personal information.
- Team leads and knowledge workers responsible for project context and decisions.
- Knowledge managers, IT leaders, security stakeholders, and business owners in organizations.

Ask for recent examples:
- Tell me about the last time you could not find important information.
- Tell me about a decision that had to be revisited because information changed.
- How did you discover the information was outdated?
- What evidence did you use to make the decision?
- What happened when sources disagreed?
- How much time, money, or risk did this create?
- What tools did you use, and what failed?
- What workaround do you use today?
- Who owns this problem and budget?
- What would make you trust an automated recommendation?

Avoid leading questions such as “Would you use an AI knowledge graph?” Ask about actual past behavior, frequency, impact, and existing spend.

## Experiment design

| Experiment | Method | Primary metric | Failure signal |
|---|---|---|---|
| Provenance | Give users generated claims with source references | Correct claim verification rate and time-to-verify | Users cannot locate or validate evidence |
| Temporal change | Modify source documents after recording facts and decisions | Precision/recall of relevant change detection | High noise or missed material changes |
| Impact analysis | Create known links between claims and decisions | Correct downstream decision identification | Irrelevant decisions repeatedly surfaced |
| Contradiction | Seed labeled conflicting claims | Precision, recall, and correct abstention | System merges conflicts or invents resolution |
| Decision memory | Ask users to reconstruct a prior decision | Completeness and elapsed time | Records do not improve reconstruction |
| Proactive alert | Run a controlled monitoring pilot | Useful-alert rate, action rate, dismissal rate | Alerts are ignored, noisy, or untrusted |
| Segment fit | Test same workflow in personal, team, and enterprise contexts | Task completion and access-control correctness | Shared model causes confusing UX or permission errors |

## Evaluation definitions

- **Precision:** true relevant findings / all findings surfaced.
- **Recall:** true relevant findings surfaced / all relevant findings in the labeled set.
- **Evidence coverage:** supported factual claims / factual claims that require support.
- **Impact accuracy:** correctly identified affected decisions / all decisions surfaced as affected.
- **Freshness latency:** elapsed time between source change availability and insight availability.
- **Useful-alert rate:** alerts confirmed as useful / alerts reviewed.
- **Dismissal rate:** alerts dismissed without action / alerts reviewed.
- **Correction rate:** system findings materially corrected by users / findings reviewed.
- **Cost per useful insight:** attributable compute and provider cost / insights confirmed useful.

Use labeled test data and human adjudication. Model self-reported confidence is not ground truth.

## Validation stages and gates

### Stage 1 — Problem discovery
Conduct structured interviews in each segment, collect real examples, estimate frequency and impact, and identify current tools and workarounds. Gate: evidence of repeated, material pain.

### Stage 2 — Competitive task benchmark
Select 8–10 products based on discovered workflows. Execute identical tasks on comparable plans. Record time, accuracy, evidence quality, failure modes, permissions, export, and price. Gate: identify an underserved workflow, not merely a missing checkbox.

### Stage 3 — Prototype evaluation
Test provenance, change impact, contradiction handling, and decision reconstruction using synthetic and permission-safe representative datasets. Gate: measurable improvement over the current workflow.

### Stage 4 — Design partners
Pilot with individuals, professional teams, and at least one enterprise-oriented partner. Track repeat usage, useful insights, alert burden, corrections, and security blockers. Gate: repeat value and operationally viable workflow.

### Stage 5 — Commercial validation
Test willingness to pay and procurement requirements. Measure storage, ingestion, retrieval, and proactive-analysis cost. Gate: credible unit economics and evidence of paid demand.

## Go/no-go principles

Do not set arbitrary numerical targets before baseline data exists. For every experiment:
1. Define the user and workflow.
2. Define labeled ground truth.
3. Set minimum acceptable precision/recall and maximum alert burden with design partners.
4. Measure against the current workflow and relevant competitors.
5. Document failures and uncertainty.
6. Decide whether to continue, narrow, redesign, or stop.

A proposed USP must pass four tests: **Problem** (important and frequent pain); **Distinctiveness** (credible advantage); **Performance** (measurable improvement); **Economics** (sustainable cost and willingness to pay).

## Research record template

For every interview or experiment, capture segment and participant role; workflow and recent real example; existing tools and workaround; frequency and impact; observed behavior and task completion; ground-truth labels and evaluator; metric results and uncertainty; customer language (with consent); follow-up questions; decision and owner.

## Current status

No customer interviews, design-partner pilots, controlled competitor task benchmark, or willingness-to-pay experiments are claimed as completed by this document. All hypotheses remain unvalidated.
