# ADR 0016: Organizations, Workspaces, and Membership Roles

- **Status:** Accepted
- **Date:** 2026-11-08
- **Decision owners:** Information OS engineering

## Context

Information OS is evolving from a single-user knowledge application into a multi-user SaaS. The product needs organizations, workspaces, invitations, and role-based administration without prematurely splitting the backend into microservices.

## Decision

1. Keep the NestJS modular monolith and PostgreSQL as the transactional source of truth.
2. Introduce an Organization as the billing and membership boundary.
3. Introduce Workspaces as named collaboration areas owned by an organization.
4. Use organization membership roles: OWNER, ADMIN, and MEMBER.
5. Require OWNER or ADMIN for workspace creation and member invitations.
6. Store invitation tokens as SHA-256 hashes, return the raw token only once to the authorized inviter, and enforce a seven-day expiry.
7. Require the accepting account's normalized email to match the invitation email.
8. Consume invitations with a conditional update inside the same transaction that creates membership, preventing replay and concurrent double acceptance.
9. Keep resource-level workspace scoping as a required follow-up before shared content is enabled. Existing user-owned content must not become visible to organization members implicitly.

## Security invariants

- A user can list only organizations where they have a membership.
- A non-member receives a not-found response for organization-scoped reads.
- Only OWNER and ADMIN can create workspaces or invite members.
- MEMBER cannot escalate privileges by supplying a role in a request.
- Invitation tokens are never persisted in plaintext.
- Invitation acceptance is bound to the invited email and is single-use.
- Organization membership does not itself grant access to another user's existing content.

## Consequences

This creates the first SaaS organization/workspace control-plane capability while preserving the existing personal content model. Before launching shared team content, a later migration must introduce explicit workspace ownership and enforce workspace authorization in every content, folder, attachment, search, chunk, and embedding query.
