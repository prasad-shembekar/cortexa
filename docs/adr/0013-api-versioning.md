# ADR-0013 API Versioning

## Status

Accepted

---

## Context

Information OS will expose versioned REST APIs to avoid breaking clients in future releases.

---

## Decision

NestJS URI Versioning has been enabled.

Current API Version

v1

Example

GET /v1/information

---

## Notes

Swagger UI currently does not display the versioned URI even though the application correctly serves versioned endpoints.

The application behavior is considered the source of truth.

This will be revisited during public API stabilization.

---

## Consequences

Positive

- Backward compatibility
- Easier API evolution
- Supports future mobile/web clients

Negative

- Swagger visualization requires further investigation.
