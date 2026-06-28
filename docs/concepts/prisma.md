# Prisma

## What is Prisma?

Prisma is a modern TypeScript ORM that provides type-safe database access through a schema-first approach.

It consists of:

- Prisma Schema
- Prisma Client
- Prisma Migrate

---

# Why are we using Prisma?

Information OS requires:

- Type safety
- Database migrations
- Excellent developer experience
- Reliable schema evolution
- Strong TypeScript integration

Prisma satisfies these requirements while remaining easy to maintain.

---

# Prisma Architecture

Application
↓
Prisma Client
↓
SQL
↓
PostgreSQL

Prisma acts as a translator between the application and the database.

---

# Schema First Development

The database structure is defined in one file.

```text
schema.prisma
```

Example

```prisma
model User {
  id    String @id @default(cuid())
  email String @unique
}
```

From this schema Prisma generates:

- SQL migrations
- Database tables
- TypeScript Client
- Types

The schema becomes the single source of truth.

---

# Prisma Components

## Prisma Schema

Defines database models and relationships.

---

## Prisma Client

Auto-generated TypeScript client used by the application.

Example

```ts
await prisma.user.findMany();
```

---

## Prisma Migrate

Manages database schema changes through versioned migrations.

Every structural database change is recorded.

---

# What is a Migration?

A migration is a version-controlled database change.

Example

Migration 001

Create User table

↓

Migration 002

Add firstName column

↓

Migration 003

Add profileImage column

Instead of manually modifying databases, migrations keep every environment synchronized.

Think of migrations as Git for the database schema.

---

# Why Prisma Instead of TypeORM?

| Feature              | Prisma    | TypeORM |
| -------------------- | --------- | ------- |
| Schema-first         | ✅        | ❌      |
| Type Safety          | Excellent | Good    |
| Developer Experience | Excellent | Good    |
| Migrations           | Excellent | Good    |
| IntelliSense         | Excellent | Good    |

---

# Best Practices

- Treat `schema.prisma` as the source of truth.
- Never modify production databases manually.
- Use migrations for every schema change.
- Commit migration files to Git.
- Regenerate Prisma Client after schema updates.

---

# Prisma in Information OS

Prisma will manage:

- Users
- Authentication
- Information
- Categories
- Tags
- Search metadata
- Audit logs
- Future AI metadata

---

# Key Takeaways

- Prisma is a schema-first ORM.
- It generates a type-safe client.
- Migrations version the database schema.
- The application works with TypeScript while Prisma translates requests into SQL.
- Prisma improves maintainability without removing the option to use raw SQL when needed.

## Common Interview Questions

### What is Prisma?

Prisma is a schema-first ORM for TypeScript that provides a type-safe database client, migration engine, and schema management.

---

### What are the main components of Prisma?

- Prisma Schema
- Prisma Client
- Prisma Migrate

---

### Why is Prisma called Schema First?

The database structure is defined inside `schema.prisma`.

From this single schema Prisma generates:

- SQL migrations
- Database tables
- TypeScript client
- Type definitions

The schema becomes the single source of truth.

---

### What is Prisma Client?

Prisma Client is an auto-generated, type-safe database client used by the application.

Example:

```ts
await prisma.user.findUnique(...)
```

---

### What are Prisma Migrations?

Prisma Migrate manages database schema evolution through version-controlled migration files.

Every structural database change is recorded and can be reproduced across all environments.

---

### Why Prisma instead of TypeORM?

Prisma offers:

- Better TypeScript support
- Schema-first design
- Excellent IntelliSense
- Reliable migrations
- Modern developer experience

---

### Can Prisma execute raw SQL?

Yes.

Prisma supports raw SQL through:

- `$queryRaw`
- `$executeRaw`

This is useful for complex or highly optimized queries.

---

## Common Mistakes

- Editing production databases manually.
- Forgetting to commit migration files.
- Ignoring generated migration SQL.
- Regenerating Prisma Client without updating schema.
- Treating generated client code as handwritten source code.

---

## Production Best Practices

- Keep `schema.prisma` as the source of truth.
- Never modify production schemas manually.
- Commit every migration.
- Review generated SQL before deployment.
- Use transactions where consistency matters.
- Keep Prisma Client version aligned with the Prisma CLI version.

---

## Related Concepts

- ORM
- PostgreSQL
- SQL
- Migrations
- Transactions
- ACID
- Database Versioning

---

## Summary

Prisma provides a modern, type-safe approach to working with relational databases. By combining schema-first modeling, automated migrations, and a generated TypeScript client, Prisma enables developers to evolve database schemas safely while maintaining excellent productivity and code quality.

# Information OS Learnings

## Prisma 7 Changes

Prisma 7 separates schema definition from configuration.

### Schema

`schema.prisma` contains:

- Models
- Relations
- Enums
- Generators
- Datasources

### Configuration

`prisma.config.ts` contains:

- Environment loading
- Migration configuration
- Datasource connection URL

This separation follows the Single Responsibility Principle.

---

## Prisma Workflow

schema.prisma

↓

Validate

↓

Migration

↓

Generated SQL

↓

PostgreSQL

↓

Generated Prisma Client

↓

NestJS Application

---

## Important Observation

Some operations are executed by PostgreSQL.

Examples:

- CURRENT_TIMESTAMP
- PRIMARY KEY
- NOT NULL

Some operations are executed by Prisma Client.

Examples:

- cuid()
- @updatedAt
- Type-safe queries
- Generated TypeScript client

Understanding where each responsibility lives is important for debugging and system design.

# Prisma Concepts

## PrismaService

Prisma Client is exposed through a global PrismaService and shared across all modules.

## Common Operations

### Create

```ts
prisma.information.create();
```

### Read

```ts
prisma.information.findUnique();
```

```ts
prisma.information.findMany();
```

### Update

```ts
prisma.information.update();
```

### Delete

```ts
prisma.information.delete();
```

## Pagination

```ts
skip;
take;
```

## Filtering

Dynamic filtering is implemented using Prisma's `where` clause.

## Sorting

Sorting is implemented using `orderBy`.

## Performance

Independent database queries are executed concurrently using `Promise.all()`.
