# Greenleaf Bistro — Production Plan

Status: agreed decisions from the grilling session. Implement in phases below.

## Settled decisions

| # | Decision | Choice |
|---|---|---|
| 1 | Product goal | Multi-terminal bistro (2–5 terminals), SaaS later if needed |
| 2 | Data loss tolerance | Not acceptable — durable storage + backups required |
| 3 | Deployment environment | Hybrid: offline-first clients + LAN server + cloud backup |
| 4 | Backend | PostgreSQL + TypeScript API (Fastify) on a LAN mini-PC |
| 5 | Infrastructure | Mini-PC + UPS at the bistro, ~NPR 150–250k budget (hardware + one-time dev) |
| 6 | IRD / CBMS | Local fiscal numbering + registers at go-live; CBMS upload queue later |
| 7 | KYC / PII | On-prem primary, encrypted at rest, 2–3 year retention, admin + front desk read, audited |
| 8 | Cutover | One-time migration script + clean-start option |
| 9 | Payments | v1: manual reference entry + QR display; auto-reconcile later |
| 10 | Implementation order | Client quick wins first, then backend core |
| 11 | Cloud backup | Nightly encrypted `pg_dump` to S3-compatible storage, 30-day retention |
| 12 | Owner account | Single owner (sahadev38@gmail.com), strong password, passkey later; never passwordless |
| 13 | Testing | Vitest for domain logic + CI on push (lint, test, build) |
| 14 | Pilot milestone | Phase 1 pilot in 2–3 weeks: server up, 2 terminals synced, server auth, fiscal sequences, nightly backup + restore drill, POS billing tested |

## Engineering defaults (low-level choices, changeable)

- Repo layout: monorepo with `apps/web` (current app), `apps/api` (Fastify), `packages/shared` (types + validators), `infra/` (deploy, backup scripts).
- ORM / migrations: Drizzle ORM + SQL migrations.
- Change feed: WebSocket (or SSE) with a `revision` cursor per branch.
- Offline outbox: IndexedDB (not localStorage), idempotent ops via `clientOpId`.
- Branching: `main` protected, feature branches per phase task.

## Target architecture

- **Server is the source of truth.** Clients keep UI state, cart, cached catalog for offline display, printing, QR, and the offline outbox.
- **Server owns:** identity + RBAC, all document number allocators (invoice, order, KOT/BOT, PO, credit note, folio), financial documents, stock ledger, audit log, KYC, settings/secrets, CBMS worker, public APIs, backups.
- **Money is command-based:** `POST /orders`, `POST /payments`, `POST /invoices/:id/credit-note`, `POST /folios/:id/post`, `POST /shifts/:id/close`, `POST /night-audit`. Generic updates to orders are rejected server-side.
- **Sequences** are allocated inside the same DB transaction as the document insert (`UPDATE ... RETURNING next_seq - 1`), per branch / fiscal year / document kind.
- **Conflict policy:** financial entities are append-only commands (reject + compensate, never last-write-wins); catalog/settings use optimistic concurrency (version / If-Match); operational state uses server-validated state machines.

## Phases

### Phase 0 — Client hardening quick wins (1–2 days)
- Remove passwordless owner login and empty-password owner seed; first-run owner password setup.
- Hash passwords (WebCrypto PBKDF2 + per-account salt) as an interim until server auth.
- Surface storage-full / private-mode write failures; add full JSON backup + restore.
- Fix localDb semantics: keep subscribed query for listeners, invoke error callback, `updateDoc` must not create missing docs, stable collation ordering.
- Code-split views (`React.lazy`) and load `xlsx` dynamically.
- Baseline Vitest tests for domain logic (Nepal totals, loyalty, localDb ordering).
- **Acceptance:** no plaintext passwords, no silent write failures, tests + build green.

### Phase 1 — Backend core & pilot (2–3 weeks)
- Postgres schema mirroring current collections; Drizzle migrations; Fastify app skeleton.
- Real auth + RBAC, manager PIN verified server-side.
- Server-side sequences for invoice/order/KOT/PO/credit note/folio.
- Command endpoints for money paths; change feed + IndexedDB outbox.
- Nightly encrypted backup to S3-compatible storage + restore drill.
- 2-terminal pilot.
- **Acceptance:** 2 terminals stay in sync; concurrent settlement never duplicates an invoice number; restore drill passes; POS billing end-to-end on the pilot.

### Phase 2 — Hybrid sync, CBMS, KYC
- Cloud backup replica / owner dashboard; CBMS upload worker with retry + status; KYC encryption, retention and access audit.

### Phase 3 — Hardening & growth
- Public API rate limiting, payment reconciliation (Fonepay/eSewa/Khalti), reporting registers, SaaS readiness if needed.

## Progress

- **Phase 0 — done** (`6002e27`): PBKDF2 local auth, no passwordless owner login, storage-failure surfacing, full JSON backup/restore, localDb semantics fixes, code splitting, 28 web tests.
- **Phase 1 — done** (`a8c1e07`, `cde5137`, `5425c7a`): Postgres + Fastify foundation, server auth/RBAC, gapless transactional invoice/order sequences, command endpoints, SSE change feed + 2-terminal browser sync, encrypted backup + restore drill, 23 server tests.
- **Phase 2 — done**: CBMS staging queue worker with backoff, KYC AES-256-GCM encryption/retention/read audit, `/overview` owner KPIs, Server Operations panel in Settings, backup/restore covering all 12 tables, 23 server tests.

## Phase 3 — Go-live readiness (implemented)
- `POST /orders/submit`: full POS order + fiscal settlement in one server transaction; `placeOrder` submits here when the API is reachable, with local fallback if it is down. Full order detail mirrored to POS/KDS/tracking views.
- `VendorCbmsTransport` in `server/src/cbms/vendorTransport.ts`: activates via `CBMS_VENDOR_URL` + `CBMS_VENDOR_TOKEN` (server-only), replaces `StagingCbmsTransport` when IRD vendor enlistment is complete.
- Windows nightly backup scheduler: `scripts/schedule-backup.ps1` + `scripts/backup.ps1` (loads `.env`, AES-256-GCM snapshot, optional `aws s3 cp` to S3-compatible bucket); `scripts/backup.sh` for Linux cron.
- Web KYC UI: `ServerKycPanel` in Guest KYC & Police Register — encrypted create/list/delete, audit viewer, retention purge.

## Remaining operational steps (credentials/hardware, not code)
- Obtain IRD/CBMS vendor credentials and set `CBMS_VENDOR_URL`/`CBMS_VENDOR_TOKEN`.
- Configure S3 bucket + AWS credentials, install the Windows scheduled task on the bistro mini-PC, and run a cloud restore drill.
- Install PostgreSQL + API on the on-prem mini-PC with UPS; point clients' `VITE_API_URL` at its LAN address.

## Known risks
- localStorage-only durability until Phase 1 lands (mitigate: Phase 0 backup/export + strict single-terminal usage).
- Client-side auth only until Phase 1 (mitigate: no shared devices, strong owner password, no passwordless login).
- Bundle size and 19 MB unoptimized images (Phase 0 / later).
