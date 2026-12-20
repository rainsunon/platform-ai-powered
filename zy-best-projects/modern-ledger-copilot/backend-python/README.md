# Modern Ledger Copilot — Python/FastAPI Backend

Python 3 implementation of the Modern Ledger Copilot backend. It is
**API-compatible** with the Spring Boot 4 reference implementation in
`../backend-java/`: same PostgreSQL schema (`schema.sql`), same camelCase JSON
contracts, same role model, and identical deterministic seed data.

## Stack

| Concern | Choice |
| --- | --- |
| Framework | FastAPI 0.115+ (Python 3.13) |
| ORM | SQLAlchemy 2.0 async + asyncpg |
| Auth | PyJWT (HS256) + bcrypt (12 rounds) |
| Config | pydantic-settings (`DB_*`, `JWT_SECRET`, `CORS_ORIGINS`, ...) |
| Database | PostgreSQL with JSONB columns + GIN index |

## Running

```bash
docker compose up -d          # starts PostgreSQL 16 on :5432
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --reload --port 8080
```

On startup the app executes `schema.sql` and seeds the demo dataset
(users, clients, members, ledger entries, bank feed, invoices, AI insights,
alert rules, waiting list, portfolio). Seeding is idempotent.

Interactive API docs: <http://localhost:8080/docs>

## Demo credentials

| Username | Password | Roles |
| --- | --- | --- |
| `admin@modernledger.com` | `admin123` | ADMIN |
| `elena.vance@modernledger.com` | `member123` | MEMBER |
| `client@apexhorizon.com` | `client123` | CLIENT |

```bash
curl -X POST localhost:8080/api/v1/auth/token \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin@modernledger.com","password":"admin123"}'
```

## Endpoint map

- `POST /api/v1/auth/token`, `POST /api/v1/auth/register`, `GET /api/v1/auth/me`
- `GET|POST /api/v1/ledger/entries[/...]`, `POST /entries/double-entry` (GAAP
  debit == credit invariant), `PATCH /entries/{id}/status`,
  `DELETE /entries/{id}` (ADMIN), `POST /query-jsonb`, `GET /by-department`,
  `GET /cost-center-total`, `GET /high-value-line-items`
- `GET /api/v1/reconcile/feed|insights`, `POST /match`, `POST /batch`
  (atomic, returns `RECONCILIATION_COMMITTED` + `auditLogId`),
  `PATCH /insights/{id}/resolve`
- `GET|POST /api/v1/invoices`, `GET|PUT|DELETE /{id}`,
  `PATCH /{id}/status`, `POST /{id}/pay`, `POST /{id}/duplicate`
- `GET|POST /api/v1/portfolio`, `GET|PUT|DELETE /{id}`, `POST /{id}/rebalance`
  (drift > 1.5pp flags `PENDING_REBALANCE`)
- `GET|PATCH /api/v1/admin/**` (ADMIN only): clients, members, rights presets
  (`PORTFOLIO_MANAGER`, `TRADING_SPECIALIST`, `OPERATIONS_ANALYST`,
  `RESTRICTED`), batch rights, alert rules, waiting list
- `POST /api/v1/postgres/jsonb-query`, `GET /cost-center-total`, `GET /stats`
- `GET /health`

## Behavioral parity notes

- CLIENT principals see only their own records; the ledger additionally
  exposes shared entries whose account name contains "cash".
- MEMBER portfolio/invoice capabilities honor the per-member `rights` JSONB
  document (e.g. `canAddPortfolioItems`).
- Ledger entry numbering continues at `JE-YYYY-0845` after seeding; invoices
  use `INV-YYYY-NNN` and duplicates `INV-YYYY-DNNN`.
- Seed UUIDs are RFC-4122 v3 names (`modern-ledger/<seed>`, MD5) — identical
  to Java's `UUID.nameUUIDFromBytes`, so both backends produce the same IDs.
