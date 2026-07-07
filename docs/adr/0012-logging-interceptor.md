# ADR-0012 Logging Interceptor

## Status

Accepted

---

## Context

Request execution details were not centrally logged.

---

## Decision

Introduce a global logging interceptor to log request method, endpoint and execution time.

---

## Example

GET /information 14ms

---

## Consequences

Positive

- Better debugging
- Performance monitoring
- Foundation for centralized observability
