# Testing Concepts

## Overview

Testing is the process of verifying that software behaves as expected. It helps detect bugs early, prevents regressions, and gives confidence when modifying existing code.

Testing is an essential part of production-grade software development.

---

# Why Testing?

Testing provides confidence that the application works correctly.

Benefits include:

- Prevents regressions
- Improves code quality
- Encourages better architecture
- Enables safe refactoring
- Documents expected behavior
- Reduces production bugs

---

# Testing Pyramid

```
                End-to-End (E2E)
            Few • Slow • Expensive

           Integration Testing
        Moderate • Medium Speed

         Unit Testing ⭐⭐⭐⭐⭐
      Many • Fast • Inexpensive
```

The majority of tests in a production application are Unit Tests.

---

# Types of Testing

## Unit Testing

Tests a single unit (function, service, or class) in complete isolation.

Characteristics

- Fast
- No database
- No network
- No external services
- Uses mocks

Example

```
InformationService.create()
```

---

## Integration Testing

Tests interaction between multiple components.

Examples

- Service + Database
- Service + Repository
- API + Database

---

## End-to-End (E2E) Testing

Tests the complete application from the user's perspective.

Example

```
HTTP Request

↓

Controller

↓

Service

↓

Database

↓

HTTP Response
```

---

# Unit Testing Architecture

Instead of using the real database

```
InformationService

↓

Prisma

↓

PostgreSQL
```

Unit Tests replace dependencies with mocks

```
InformationService

↓

Mock Prisma

↓

Fake Data
```

This keeps tests fast and independent.

---

# Mocking

A mock replaces a real dependency with a fake implementation.

Example

Instead of

```ts
prisma.information.create();
```

we use

```ts
jest.fn();
```

The service believes it is talking to a database, while actually interacting with a fake object.

---

# Why Mock Dependencies?

Unit Tests should only verify one component.

Example

Testing

```
InformationService
```

should NOT also test

- PostgreSQL
- Docker
- Network
- Prisma

Those components have their own tests.

---

# Dependency Injection and Testing

Dependency Injection makes testing easier.

Instead of creating dependencies inside a class

```
new PrismaService()
```

NestJS injects them.

During testing we inject

```
MockPrismaService
```

instead of the real implementation.

---

# Arrange – Act – Assert (AAA Pattern)

Every unit test follows three steps.

## Arrange

Prepare data and mocks.

Example

```ts
const dto = {
  title: "Prisma",
};
```

---

## Act

Execute the function.

```ts
await service.create(dto);
```

---

## Assert

Verify the expected outcome.

```ts
expect(result).toEqual(...)
```

---

# Test Structure

A test file generally contains

```
describe()

beforeEach()

it()

expect()
```

---

## describe()

Groups related tests.

Example

```
InformationService
```

---

## beforeEach()

Runs before every test.

Used for

- Creating services
- Resetting mocks

---

## it()

Defines one test case.

Example

```
should create information
```

---

## expect()

Verifies expected behavior.

Examples

```
expect(result).toEqual(...)
expect(...).toHaveBeenCalled()
expect(...).toThrow()
```

---

# Test Isolation

Each test should be independent.

Tests must not depend on

- Previous tests
- Shared state
- Existing database records

Every test should be executable individually.

---

# Deterministic Tests

A good unit test always produces the same result.

Avoid

- Random numbers
- Current time
- External APIs
- Network requests

unless mocked.

---

# Code Coverage

Code Coverage measures how much application code is exercised by tests.

Common metrics

- Statements
- Branches
- Functions
- Lines

High coverage does not always mean high quality, but very low coverage often indicates missing tests.

---

# Characteristics of Good Tests

Good tests are

- Fast
- Independent
- Readable
- Repeatable
- Deterministic
- Focused on one behavior

---

# Characteristics of Bad Tests

Bad tests

- Depend on databases
- Depend on APIs
- Test multiple behaviors
- Contain unnecessary logic
- Fail randomly

---

# Enterprise Testing Strategy

Large applications generally follow

```
Many Unit Tests

↓

Some Integration Tests

↓

Few End-to-End Tests
```

This balances confidence with execution speed.

---

# Testing Workflow

```
Write Feature

↓

Write Unit Tests

↓

Run Tests

↓

Refactor

↓

Run Tests Again

↓

Commit
```

---

# Information OS Testing Strategy

Current Sprint

- Unit Tests for Services

Future Sprints

- Repository Tests
- Controller Tests
- Integration Tests
- End-to-End Tests
- API Contract Tests
- Performance Tests

---

# Key Takeaways

- Unit Tests verify one component in isolation.
- Mock external dependencies.
- Use Dependency Injection for easier testing.
- Follow the Arrange–Act–Assert pattern.
- Tests should be deterministic and repeatable.
- Unit Tests form the foundation of a production testing strategy.

There are 3 kinds of tests.

# Unit Test

Tests

One class

Fast.

No DB.

No API.

# Integration Test

Tests

Service

↓

Database

Real DB.

# E2E Test

Tests

HTTP

↓

Controller

↓

Service

↓

Prisma

↓

Database

Everything.

# Mock

Arrange

↓

Act

↓

## Assert

- Arrange
  Prepare data
  const dto = {
  title: 'Prisma Notes',
  content: '...',
  type: InformationType.NOTE,
  };

- Act
  Call
  await service.create(dto);
  Assert

- Verify
  expect(mockPrisma.information.create).toHaveBeenCalled();
