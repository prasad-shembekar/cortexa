# Docker

## What problem does Docker solve?

Docker solves the "Works on My Machine" problem.

Without Docker, every developer installs dependencies manually. Different operating systems, versions, and configurations often produce inconsistent behavior.

Docker packages applications and their dependencies into isolated containers, ensuring every environment behaves consistently.

---

# Why are we using Docker in Information OS?

Docker is used to manage infrastructure.

Instead of manually installing PostgreSQL or Redis, we define infrastructure as code.

Every developer can start the required services using a single command.

```bash
docker compose up -d
```

Benefits:

- Consistent development environments
- Faster onboarding
- Infrastructure as Code
- Easy upgrades
- Production parity

---

# Core Concepts

Docker consists of four primary building blocks:

```
Image
   ↓
Container
   ↓
Volume
   ↓
Network
```

---

# Images

An Image is a read-only blueprint used to create containers.

Think of an Image as a class in Object-Oriented Programming.

Example:

```
postgres:17
```

An image contains:

- Operating system layers
- Application binaries
- Default configuration

Images are immutable.

---

# Containers

A Container is a running instance of an Image.

Think of it as an object created from a class.

Example:

```
postgres:17
        ↓
information-os-postgres
```

Containers are isolated and include:

- Process
- Filesystem
- Environment Variables
- Network

Containers should be treated as disposable.

---

# Volumes

Containers should never permanently store important data.

Volumes provide persistent storage.

Example:

```
postgres-data
```

Without a volume:

```
Delete Container
        ↓
Database Lost
```

With a volume:

```
Delete Container
        ↓
Database Still Exists
```

---

# Networks

Docker Compose automatically creates an isolated network.

Containers communicate using service names.

Example:

```
Backend
    ↓
postgres:5432
```

instead of

```
localhost:5432
```

---

# Docker Compose

Docker Compose manages multiple containers through a single YAML file.

Instead of manually starting services individually, everything is described declaratively.

Example services:

- PostgreSQL
- Redis
- Backend
- Frontend
- MinIO
- Mailpit

Start all infrastructure:

```bash
docker compose up -d
```

---

# Why not install PostgreSQL manually?

Manual installation introduces inconsistencies.

Developer A

- PostgreSQL 17

Developer B

- PostgreSQL 16

Developer C

- Different password

Developer D

- Different locale

Docker guarantees identical infrastructure for every developer.

---

# Information OS Architecture

```
Browser
    ↓
Next.js
    ↓
NestJS
    ↓
Prisma
    ↓
PostgreSQL
    ↓
Docker
    ↓
Volume
```

---

# Useful Commands

Start Infrastructure

```bash
docker compose up -d
```

Stop Infrastructure

```bash
docker compose down
```

View Running Containers

```bash
docker ps
```

View Logs

```bash
docker logs information-os-postgres
```

Enter Container

```bash
docker exec -it information-os-postgres bash
```

---

# Key Takeaways

- Image = Blueprint
- Container = Running Instance
- Volume = Persistent Storage
- Network = Communication Layer
- Docker Compose = Infrastructure Manager

---

# CTO Notes

Docker is not used because it is popular.

It solves real engineering problems:

- Reproducible environments
- Consistent deployments
- Faster onboarding
- Infrastructure as Code
- Production parity

Understanding Docker fundamentals is more important than memorizing Docker commands.

## CTO Lessons

### Lesson 1 — Images vs Containers vs Volumes

Docker consists of three fundamental concepts.

**Image**

- A read-only blueprint.
- Comparable to a class in Object-Oriented Programming.
- Example: `postgres:17`

**Container**

- A running instance of an Image.
- Comparable to an object created from a class.
- Example: `information-os-postgres`

**Volume**

- Persistent storage outside the container.
- Used to retain application data even when containers are removed or recreated.
- Example: `postgres-data`

Relationship:

Image
↓
Container
↓
Volume

---

### Lesson 2 — Why Docker Compose?

Docker Compose allows multiple containers to be defined and started using a single configuration file.

Instead of manually installing and configuring every service, the entire infrastructure is described declaratively.

Example:

- PostgreSQL
- Redis
- MinIO
- Backend
- Frontend

can all be started with:

```bash
docker compose up -d
```

This approach is known as **Infrastructure as Code (IaC)**.

Benefits:

- Reproducible environments
- Faster onboarding
- Easier deployments
- Consistent development workflow
- Version-controlled infrastructure
