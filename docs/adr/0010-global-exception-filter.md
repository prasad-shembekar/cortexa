# ADR-0010 Global Exception Filter

## Status

Accepted

---

## Context

NestJS default error responses were inconsistent with successful responses.

---

## Decision

Introduce a global exception filter to standardize error responses.

---

## Standard Error Response

```json
{
  "success": false,
  "statusCode": 404,
  "message": "...",
  "timestamp": "...",
  "path": "/information/1"
}
```

---

## Consequences

Positive

- Consistent API contract
- Better frontend experience
- Centralized error handling
