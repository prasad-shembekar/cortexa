# ADR-0014 Authentication Strategy

## Status

Accepted

---

## Context

Information OS requires secure authentication to support multi-user access.

---

## Decision

JWT Authentication with Refresh Tokens will be used.

Passwords will never be stored in plain text.

Passwords will be hashed using bcrypt.

Authentication and User Management will remain separate modules.

---

## Consequences

Positive

- Stateless authentication
- Scalable
- Secure password storage
- Clear module boundaries

Negative

- Token refresh complexity
