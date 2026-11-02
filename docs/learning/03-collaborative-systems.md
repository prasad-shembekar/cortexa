# 03 — Real-Time Collaboration Architecture

> A collaborative editor is not just a text box connected to a database. It is a distributed system in which multiple users edit shared state over unreliable networks.

## 1. The problem

Alice and Bob open the same document.

- Alice inserts text.
- Bob deletes text.
- Both work from local copies.
- Network messages can be delayed, duplicated or reordered.

If both save the entire document, the later save can overwrite the earlier user's work.

A database transaction does not automatically merge concurrent editing intent.

## 2. Two major approaches

### Operational Transformation (OT)

OT represents edits as operations and transforms concurrent operations so they remain meaningful against the changing document.

Simple example:

- Alice inserts text at position 6.
- Bob deletes text beginning at position 6.
- The collaboration algorithm transforms one operation based on the other.

The exact transformation depends on the algorithm and operation semantics.

### Conflict-free Replicated Data Types (CRDTs)

CRDTs are data structures designed so replicas can merge updates and converge under their specified assumptions.

Useful properties include:

- **Commutativity:** order of concurrent operations does not change the final result.
- **Associativity:** grouping operations does not change the result.
- **Idempotence:** applying the same update repeatedly has no additional effect.

A text CRDT needs more than a simple counter: it must represent insertions, deletions, ordering and identities.

## 3. OT vs CRDT

| Dimension | OT | CRDT |
|---|---|---|
| Main idea | Transform concurrent operations | Merge replicated state |
| Coordination | Often centralized around a collaboration server | Can support decentralized or server-coordinated replication |
| Offline editing | Possible, with complex reconnection and transformation | Often a natural strength |
| Complexity | Operation transformation and history | Metadata, merge semantics and lifecycle |
| Trade-off | Coordination and ordering logic | Metadata and synchronization overhead |

Neither is universally superior. Choose based on offline requirements, concurrency, document model, performance, operational maturity and product semantics.

## 4. Technical convergence is not business conflict resolution

OT or CRDT can help replicas converge. They do not decide every product-level conflict.

Examples:

| Situation | Product decision |
|---|---|
| Two users edit different paragraphs | Merge |
| Two users insert at the same position | Deterministic ordering |
| Two users change the same title | Defined policy or ask user |
| One user deletes while another edits | Explicit delete/edit policy |
| Access revoked during editing | Reject further protected operations |

A converged result is not automatically the business-correct result.

## 5. Collaboration architecture

```text
Browser editor (local state)
        |
        | WebSocket
        v
Collaboration gateway
        |
        +-- Authentication
        +-- Room authorization
        +-- Operation authorization
        |
        v
OT / CRDT collaboration engine
        |
        +-- Cross-instance messaging
        +-- Durable updates / snapshots
        +-- Presence
        |
        v
Storage and recovery
```

The frontend should support local editing, remote updates, connection state, reconnection and recovery. The server must validate operations and persist changes according to the chosen collaboration protocol.

## 6. WebSocket security

A WebSocket connection can remain open for a long time. Permission can change after the handshake.

Validate separately:

1. **Connection:** Is the caller authenticated?
2. **Room join:** Can the caller access this document?
3. **Operation:** Can the caller perform this action now?

Security controls:

- Use `wss://` in production.
- Validate token/session identity, expiry, issuer and audience.
- Validate allowed `Origin` values.
- Protect cookie-authenticated sockets against Cross-Site WebSocket Hijacking.
- Avoid long-lived access tokens in URL query strings.
- Rate-limit connections and messages.
- Limit message size and validate message schemas.
- Never trust client-supplied user, tenant or role values.
- Authorize before joining a room and for protected operations.

A previously authorized connection is not permanent permission.

## 7. Permission revocation

Example: Alice revokes Bob's Editor access while Bob is connected.

```text
PostgreSQL commits revocation
        |
        v
Transactional outbox event
        |
        v
Publisher / queue
        |
        v
Collaboration instances receive event
        |
        +-- Invalidate Bob's authorization
        +-- Remove Bob from the room
        +-- Reject further protected operations
        +-- Close or restrict the connection
```

Use two complementary controls:

- **Proactive revocation:** Push permission changes to active sessions.
- **Operation-time enforcement:** Reject operations if current permission is no longer valid.

For sensitive operations, define the revocation guarantee and validate against authoritative policy as required. Cached room membership must not silently outlive permission.

## 8. Presence is ephemeral state

Presence describes temporary activity:

- Online / offline.
- Viewing a document.
- Cursor location.
- Typing indicator.

Presence is not durable document content and is not an authorization source.

| Data | Typical handling |
|---|---|
| Document content | Durable storage |
| Permissions | Authoritative database |
| Edit history | Durable storage |
| Cursor and typing state | Ephemeral presence |
| Online status | Heartbeat / lease with expiry |

Redis TTLs or leases can help expire presence after a disconnect. Share presence only with authorized participants and avoid retaining unnecessary behavioral data.

## 9. Reconnection and recovery

```text
Disconnect
   |
   v
Reconnect with backoff
   |
   v
Reauthenticate
   |
   v
Reauthorize document access
   |
   v
Request missing updates
   |
   v
Synchronize with durable state
   |
   v
Resume editing
```

Never restore room membership solely because the browser was previously connected. Reconnection requires fresh authorization.

## 10. Reliability concerns

| Failure | Required behavior |
|---|---|
| Network disconnect | Detect and reconnect |
| Duplicate update | Protocol-safe idempotent handling |
| Missing updates | Synchronize from durable state |
| Out-of-order updates | Apply protocol ordering/version rules |
| Server restart | Recover from durable state/snapshots |
| Slow client | Bounded queues and backpressure |
| Permission revoked | Reject operations and remove access |
| Invalid message | Reject, rate-limit and record telemetry |

Do not drop arbitrary document operations and assume the editor will recover. Use the selected collaboration protocol's synchronization mechanism.

## 11. Scaling across instances

If Alice connects to API instance 1 and Bob to instance 3, updates must reach both users.

Redis Pub/Sub or another messaging mechanism can distribute messages between instances. However, Pub/Sub is not durable storage: messages can be missed during disconnects.

Use durable updates/snapshots and a reconnect synchronization protocol. Design connection routing, backpressure, worker coordination and recovery explicitly.

## 12. Technology choices to evaluate

Potential ecosystem for Information OS:

| Component | Candidate | Role |
|---|---|---|
| Rich-text editor | Tiptap | Editor UI and document schema |
| Shared data model | Yjs | CRDT-based shared state |
| Collaboration server | Hocuspocus | WebSocket collaboration infrastructure |
| Cross-instance coordination | Redis | Messaging / ephemeral coordination |
| Durable metadata and permissions | PostgreSQL | Source of truth |

These are candidates, not implemented repository dependencies or final architecture decisions. Verify current capabilities, persistence adapters, licensing, security model and operating cost before adoption.

## 13. CTO trade-offs

- WebSockets reduce interaction latency but introduce long-lived connection operations.
- CRDTs support flexible replication but add metadata and lifecycle complexity.
- Presence improves UX but creates ephemeral state and privacy considerations.
- Aggressive permission checks improve security but can add latency.
- Redis supports coordination but is not a durable event log.
- Offline editing improves resilience but makes revocation and synchronization more complex.

## 14. CTO self-check

1. Why doesn't a database transaction solve concurrent text editing?
2. What is the difference between OT and CRDT?
3. Why are connection, room and operation authorization separate?
4. What should happen when access is revoked during an active session?
5. Why is presence not proof of authorization?
6. Why must reconnecting clients reauthenticate and reauthorize?
7. Why is Redis Pub/Sub insufficient as the only durable collaboration mechanism?
8. How should a slow client recover without losing document updates?

**Design principle to remember:** Real-time collaboration must converge document state, preserve durable updates, recover from network failure and continuously enforce current authorization.
