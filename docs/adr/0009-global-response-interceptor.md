# ADR-0009 Global Response Interceptor

## Status

Accepted

---

## Context

Every controller returned responses in different formats.

Frontend required a consistent API contract.

---

## Decision

Introduce a global response interceptor responsible for formatting successful responses.

---

## Standard Response

```json
{
  "success": true,
  "message": "...",
  "timestamp": "...",
  "data": {}
}
```

---

## Consequences

Positive

- Consistent API contract
- Cleaner controllers
- Easier frontend integration

Negative

- Slight increase in framework complexity
