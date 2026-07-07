# ADR-0011 Environment Validation

## Status

Accepted

---

## Context

Missing or invalid environment variables caused runtime failures.

---

## Decision

Validate environment variables during application startup using Joi.

---

## Consequences

Positive

- Fail Fast
- Safer deployments
- Predictable startup behavior

Negative

- Startup fails immediately if configuration is invalid
