# 01 — Security Architecture

> The goal of security is not merely to stop unauthenticated users. It is to ensure every identity can access only the resources and actions it is allowed to use.

## 1. The simple mental model

Every protected request asks three questions:

1. **Who are you?** — Authentication.
2. **What are you allowed to do?** — Authorization.
3. **Which exact resource are you trying to access?** — Resource-level policy.

```text
Request
  |
  v
Authentication: establish identity
  |
  v
Authorization: evaluate action + resource
  |
  +---- denied ----> reject
  |
 allowed
  |
  v
Perform operation using scoped data access
```

A valid login does not mean a user can access every document.

## 2. Authentication vs authorization

| Concept | Question | Example |
|---|---|---|
| Authentication | Who is the caller? | Verify a JWT and establish Bob's user ID |
| Authorization | Can this caller perform this action? | Bob may read his document but not Alice's private document |

The backend must derive identity from a trusted authentication context. Never trust a `userId`, `tenantId` or role sent by the browser as proof of identity or permission.

## 3. BOLA / IDOR: why object IDs are not permissions

**Broken Object Level Authorization (BOLA)** occurs when an API lets a caller access an object without checking whether the caller is allowed to access it.

Example:

- Alice owns folder `folder-A`.
- Bob changes a request body to include `folder-A`.
- The API updates the folder relationship using only the folder ID.

A UUID is difficult to guess, but it is not an authorization control.

**Rule:** Every operation must validate access to the actual resource being read or changed.

## 4. Where authorization belongs

| Layer | Responsibility |
|---|---|
| Frontend | Improve UX by hiding actions the user cannot perform |
| Authentication guard | Verify identity and establish trusted request context |
| Controller | Validate request shape and pass trusted identity to application logic |
| Service / policy layer | Apply business authorization rules |
| Repository | Use owner-, tenant- or permission-scoped queries |
| Database | Enforce integrity constraints; optionally add row-level security |
| Tests and monitoring | Detect regressions and suspicious access patterns |

Frontend checks are not security boundaries. A user can modify requests outside the UI.

### Owner-scoped query

Illustrative Prisma-style example:

```ts
const folder = await prisma.folder.findFirst({
  where: {
    id: folderId,
    userId: authenticatedUserId,
  },
});
```

For mutations, scope the mutation itself where practical. A separate check followed by an unscoped update can introduce a time-of-check/time-of-use (TOCTOU) gap.

## 5. Authorization models

| Model | How it works | Example |
|---|---|---|
| Ownership | Resource belongs to a user | Alice owns a private note |
| RBAC | Permissions are assigned to roles | Editor can edit workspace content |
| ABAC | Decision uses user, resource or environment attributes | Only Finance users can read Finance-classified records |
| ReBAC | Decision uses relationships between identities and resources | Alice shares one document with Bob as Editor |

These models can be combined. For Information OS, start with clear ownership rules and simple roles. Add relationship-based sharing when collaboration requires it. Avoid building a generic policy engine before requirements justify it.

## 6. Multi-tenancy and isolation

A tenant is a customer or organization boundary. A workspace may be a smaller collaboration boundary within a tenant.

```text
Tenant
  |
  +-- Members
  |
  +-- Workspaces
        |
        +-- Folders
        +-- Documents
        +-- Attachments
```

Every data-access path must enforce the correct scope.

Bad pattern:

```ts
where: { id: documentId }
```

Safer pattern, when tenant ownership is the policy:

```ts
where: {
  id: documentId,
  tenantId: authenticatedTenantId,
}
```

For shared resources, tenant scope alone is not enough: workspace membership and explicit permissions may also be required.

**Database foreign keys enforce relationships and integrity; they do not automatically enforce authorization.**

PostgreSQL Row-Level Security (RLS) can provide additional row-level enforcement. It requires careful transaction-scoped identity context, connection-pool hygiene and tests. RLS complements application authorization; it does not remove the need for it.

## 7. Protect every data path

Security must follow the data, not just the REST endpoint.

| System | Common leak | Required control |
|---|---|---|
| PostgreSQL | Unscoped query | Ownership / tenant / permission predicates |
| OpenSearch | Missing tenant filter | Apply authorization filters inside the search query |
| Search facets and suggestions | Counts or snippets reveal private data | Apply the same scope to hits, aggregations, suggestions and highlights |
| Object storage | Guessable object key or long-lived link | Private objects; authorize before issuing short-lived download access |
| Redis cache | Shared cache key returns another user's data | Include correct tenant / permission scope and invalidate on permission changes |
| Background workers | Job trusts stale client permission | Use trusted job context and revalidate when acting for a user |
| WebSockets | Old room membership survives revocation | Revoke active sessions and reject subsequent operations |

OpenSearch is a derived search projection, not the authority for access decisions. For sensitive results, validate current permissions against the authoritative policy before returning content.

## 8. Defense in depth

Defense in depth means several complementary controls protect the same asset.

1. Authenticate every caller.
2. Deny by default.
3. Enforce resource-level authorization on the server.
4. Scope repository queries and mutations.
5. Add database integrity controls and consider RLS where justified.
6. Secure files, search, caches, queues and WebSockets.
7. Record important permission changes and sensitive actions.
8. Test allowed and denied cases automatically.
9. Monitor repeated denials and unusual access patterns.

No single layer should be treated as a complete solution.

## 9. Security testing matrix

| Scenario | Expected result |
|---|---|
| Alice reads her private document | Allow |
| Bob reads Alice's private document | Deny |
| Bob moves his content into Alice's private folder | Deny |
| Bob accesses a document explicitly shared with him | Allow only the granted actions |
| Viewer attempts to edit | Deny |
| User searches another tenant's documents | No private data, snippets, counts or facets leak |
| User guesses an attachment key | No access without authorization |
| Permission is revoked during an active session | Further protected operations are rejected |

For denied mutations, verify that persistent state did not change.

## 10. CTO trade-offs

- Stronger authorization checks can add database reads and latency.
- Caching permissions improves performance but creates invalidation and staleness risks.
- RLS adds defense in depth but increases operational and testing complexity.
- Denying access when the policy service is unavailable protects confidentiality but can reduce availability.
- Shared workspaces require richer policies than personal ownership.

Choose guarantees based on data sensitivity and business requirements. Document the failure behavior explicitly.

## 11. Quick glossary

- **BOLA:** API caller accesses an object without proper object-level authorization.
- **IDOR:** Insecure direct object reference; a common way BOLA appears.
- **Least privilege:** Give each identity only the access it needs.
- **Deny by default:** Unknown or unproven permission means no access.
- **Tenant isolation:** One customer cannot access another customer's data.
- **PEP:** Policy Enforcement Point; enforces an authorization decision.
- **PDP:** Policy Decision Point; evaluates whether access is allowed.
- **TOCTOU:** Time-of-check to time-of-use; state can change between validation and action.
- **RLS:** Row-Level Security enforced by the database.

## 12. CTO self-check

1. Why is a valid JWT not proof that a user owns a document?
2. Why are frontend route guards not security controls?
3. Why must OpenSearch apply tenant filters before returning results?
4. Why don't foreign keys replace authorization?
5. What should happen when a permission check cannot be completed?
6. Which tests prove that a denied operation did not modify data?

**Design principle to remember:** Never trust an identifier as proof of permission. Establish identity, evaluate the action against the resource, and enforce the decision at every data-access boundary.
