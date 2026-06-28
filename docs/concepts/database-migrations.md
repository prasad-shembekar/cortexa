# Database Migrations

## What is a Database Migration?

A database migration is a version-controlled change to a database schema.

Instead of manually modifying database tables, developers describe changes in code. Migration tools then generate and execute the required SQL.

Database migrations allow every environment (Development, Testing, Staging and Production) to evolve in a predictable and repeatable way.

---

# Why do Database Migrations exist?

As software evolves, database schemas change.

Example timeline:

Day 1

Users

- id
- email

↓

Day 10

Add

- firstName

↓

Day 20

Add

- profileImage

↓

Day 30

Create

- Information

↓

Day 45

Create

- Tags

Without migrations, every developer would manually modify their local database, leading to inconsistencies.

Migrations solve this by making schema changes version-controlled and reproducible.

---

# How Migrations Work

Application Developer

↓

Modify `schema.prisma`

↓

Generate Migration

↓

SQL Migration File

↓

Execute SQL

↓

Database Updated

↓

Commit Migration to Git

Every developer receives the same database changes by pulling the latest code and running migrations.

---

# Prisma Migration Workflow

1. Modify `schema.prisma`.
2. Validate the schema.
3. Generate a migration.
4. Apply the migration to the database.
5. Generate the Prisma Client.
6. Commit the migration files to Git.

Example:

```bash
pnpm prisma validate

pnpm prisma migrate dev --name init

pnpm prisma generate
```

---

# Migration Directory

Prisma stores migrations inside:

```text
prisma/
└── migrations/
    ├── 20260628133000_init/
    │   └── migration.sql
    └── migration_lock.toml
```

Each migration contains the SQL required to move the database from one version to the next.

---

# Why Commit Migrations?

Migration files are source code.

They provide:

- Complete schema history
- Team synchronization
- Production deployment consistency
- Rollback capability
- Audit trail

Migration files should always be committed to Git.

---

# Migration Naming

Use descriptive names.

Good

```text
init
add-user-table
add-tags
create-information
add-search-index
```

Avoid

```text
update
changes
fix
test
new
```

Migration names should describe the business change.

---

# Development vs Production

## Development

Use:

```bash
pnpm prisma migrate dev
```

This command:

- Generates SQL
- Applies the migration
- Updates the local database
- Regenerates Prisma Client

---

## Production

Use:

```bash
pnpm prisma migrate deploy
```

This command only applies existing migrations.

Production environments should never generate new migrations.

---

# Rollbacks

Database rollbacks should be handled carefully.

Rather than editing previous migrations, create a new migration that safely reverses the change.

Migration history should remain immutable.

---

# Common Mistakes

- Modifying the production database manually.
- Editing old migration files after they have been shared.
- Forgetting to commit migration files.
- Deleting migration history.
- Running development migration commands in production.

---

# Production Best Practices

- Keep `schema.prisma` as the source of truth.
- Review generated SQL before deployment.
- One logical database change per migration.
- Keep migrations small and descriptive.
- Test migrations before production deployment.
- Back up production databases before applying migrations.
- Never rewrite migration history on shared environments.

---

# Related Concepts

- Prisma
- ORM
- PostgreSQL
- SQL
- Database Versioning
- ACID Transactions
- Schema Design

---

# Information OS Usage

Information OS uses Prisma Migrate to manage all database schema changes.

Every structural database change will:

1. Begin in `schema.prisma`.
2. Generate a migration.
3. Be committed to Git.
4. Be applied consistently across all environments.

This ensures that every developer and every deployment uses the same database schema.

---

# Common Interview Questions

### What is a database migration?

A migration is a version-controlled change to a database schema that allows databases to evolve safely and consistently.

---

### Why are migrations important?

They provide:

- Version control
- Team synchronization
- Safe deployments
- Repeatable schema changes
- Auditability

---

### Why should migration files be committed?

Because they represent the complete history of the database schema and ensure every environment evolves identically.

---

### What is the difference between `migrate dev` and `migrate deploy`?

`migrate dev`

- Development only
- Creates new migrations
- Applies them locally
- Regenerates Prisma Client

`migrate deploy`

- Production
- Applies existing migrations only
- Never generates new migrations

---

# Summary

Database migrations are the version control system for your database schema.

Just as Git tracks changes to application code, migrations track changes to the database structure. By keeping schema changes version-controlled, reviewed, and committed to Git, teams can evolve databases safely while ensuring every environment remains consistent.

## First Migration Analysis

Migration Name

init

Generated SQL

- Created Information table.
- Created PRIMARY KEY constraint.
- Used PostgreSQL TIMESTAMP(3).
- Used CURRENT_TIMESTAMP for createdAt.

Important observations

- String maps to TEXT.
- String? maps to nullable TEXT.
- @default(now()) becomes CURRENT_TIMESTAMP.
- @id becomes PRIMARY KEY.
- @default(cuid()) is generated by Prisma Client, not PostgreSQL.
- @updatedAt is managed by Prisma Client during updates.

This demonstrates that Prisma is a SQL generator rather than a database replacement.
