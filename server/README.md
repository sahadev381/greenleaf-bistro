# Greenleaf API

PostgreSQL + Fastify backend for Greenleaf Bistro. It is the source of truth for
authentication/RBAC, gapless fiscal sequences and financial documents.

## Requirements

- Bun (or Node 22+)
- PostgreSQL 16 (dev uses Docker)

## Dev database

```powershell
docker run -d --name greenleaf-pg -e POSTGRES_USER=greenleaf -e POSTGRES_PASSWORD=greenleaf_dev -e POSTGRES_DB=greenleaf -p 5433:5432 postgres:16-alpine
docker exec greenleaf-pg psql -U greenleaf -d greenleaf -c "CREATE DATABASE greenleaf_test"
```

## Setup

```powershell
cd server
bun install
copy .env.example .env   # adjust OWNER_PASSWORD
bun run db:generate     # only after schema changes
bun run db:migrate
bun run seed            # creates branch BR_MAIN + owner account
bun run dev             # http://localhost:4000
```

## Test

```powershell
bun run test
```

Tests run against `TEST_DATABASE_URL` (real Postgres) and cover auth/RBAC,
order numbering, idempotent settlement and concurrent invoice allocation.

## API (pilot)

| Method | Path | Roles |
|---|---|---|
| GET | `/health` | public |
| POST | `/auth/login` `{username,password}` | public |
| POST | `/auth/logout` | any signed-in |
| GET | `/auth/me` | any signed-in |
| POST | `/orders` | admin, manager, cashier, front_desk |
| POST | `/orders/:id/pay` | admin, manager, cashier, front_desk |
| GET | `/orders` | any signed-in |
| GET | `/orders/:id` | any signed-in |

Invoice numbers are allocated inside the settlement transaction
(`sequences` table, `UPDATE ... RETURNING next_seq - 1`), so concurrent
terminals can never receive the same fiscal invoice number.
