# Infrastructure

## Overview

Cortexa infrastructure is containerized using Docker.

Infrastructure is defined as code to ensure every developer runs an identical environment.

---

# Current Infrastructure

## Docker

Purpose

Containerization of external services.

Benefits

- Reproducible environments
- Easy onboarding
- Infrastructure as Code
- Production parity

---

## PostgreSQL

Version

17

Container

cortexa-postgres

Port

5432

Database

`information_os` (legacy local database identifier retained for existing developer environments; it is not the Cortexa product name).

Volume

postgres-data

Purpose

Primary relational database.

---

## Docker Network

Docker Compose automatically creates an isolated network for project services.

Containers communicate securely through this network.

---

## Docker Volume

Volume Name

```
postgres-data
```

Purpose

Persist PostgreSQL data independently of the container lifecycle.

---

# Commands

Start Infrastructure

```bash
docker compose --env-file .env -f docker/docker-compose.yml up -d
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
docker logs cortexa-postgres
```

---

# Current Infrastructure Diagram

```
Host Machine
      │
      ▼
Docker Engine
      │
      ▼
Docker Network
      │
      ▼
PostgreSQL Container
      │
      ▼
Named Volume
```

---

# Sprint Status

✅ Docker Installed

✅ PostgreSQL Running

✅ Docker Network Created

✅ Docker Volume Created

⬜ Prisma

⬜ Swagger

⬜ Authentication
