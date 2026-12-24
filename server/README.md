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
| GET | `/events?token=<bearer>` | any signed-in (SSE change feed) |
| GET | `/overview` | any signed-in (owner KPIs) |
| GET | `/cbms/jobs` | any signed-in |
| POST | `/cbms/process` | admin, manager |
| POST | `/kyc` | admin, front_desk (AES-256-GCM at rest) |
| GET | `/kyc` , `GET /kyc/:id` | admin, front_desk (every read audited) |
| DELETE | `/kyc/:id` | admin |
| GET | `/kyc/audit` , `POST /kyc/purge-expired` | admin |

| POST | `/orders/submit` | admin, manager, cashier, front_desk (full POS order + fiscal invoice) |

## Phase 2 config

- `KYC_ENCRYPTION_KEY`: 64 hex chars (32 bytes) AES-256-GCM key for guest KYC payloads.
- `KYC_RETENTION_YEARS`: default 3. `POST /kyc/purge-expired` soft-deletes expired records.
- CBMS transport defaults to `staging` (validates and queues IRD-formatted JSON; no live IRD submission until vendor enlistment + credentials). Set `CBMS_VENDOR_URL` + `CBMS_VENDOR_TOKEN` to use `VendorCbmsTransport` (credentials stay server-side). A 60s timer drains the queue with exponential backoff.
- Nightly backup scheduler (Windows): `powershell -ExecutionPolicy Bypass -File scripts/schedule-backup.ps1` registers a daily 23:30 task running `scripts/backup.ps1` (loads `.env`, encrypts full Postgres snapshot, optionally uploads to S3 via `aws s3 cp`). Restore drill: `BACKUP_PASSPHRASE=... bun scripts/restore.ts backups/<file>.json.enc`.

## Backup & restore drill

```powershell
# nightly (data snapshot -> AES-256-GCM encrypted file)
BACKUP_PASSPHRASE=... bun scripts/backup.ts
# optional S3 upload when S3_BUCKET / S3_ENDPOINT / AWS_* are set
sh scripts/backup.sh

# restore drill
BACKUP_PASSPHRASE=... bun scripts/restore.ts backups/<file>.json.enc
```

`scripts/backup.sh` is the cron entrypoint; run it from `server/` with
`DATABASE_URL` and `BACKUP_PASSPHRASE` set.

Invoice numbers are allocated inside the settlement transaction
(`sequences` table, `UPDATE ... RETURNING next_seq - 1`), so concurrent
terminals can never receive the same fiscal invoice number.
