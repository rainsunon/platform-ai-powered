# Modern Ledger & Copilot — Java 25 / Spring Boot 4 Backend

Production implementation of the backend that the React client (`../client`) previews
in its **Dual Backend Hub** screen. Built with:

| Component      | Technology                                              |
|----------------|---------------------------------------------------------|
| Runtime        | Java 25 (Virtual Threads enabled)                       |
| Framework      | Spring Boot 4.0.0 / Spring Security 7                   |
| Data           | Spring Data JPA (Hibernate 7) + PostgreSQL 17           |
| JSONB          | Native `@JdbcTypeCode(SqlTypes.JSON)` mapping (JSONB columns, GIN indexed) |
| Auth           | Stateless JWT (JJWT 0.12.6) + BCrypt, roles: `ADMIN`, `MEMBER`, `CLIENT` |
| Build          | Maven (single module)                                   |

## Quick start

```bash
# 1. Start PostgreSQL 17
docker compose up -d

# 2. Run the service (creates schema.sql DDL + seeds demo data on first boot)
mvn spring-boot:run
```

The API listens on `http://localhost:8080`. Health check: `GET /health`.

### Seed users (created on first boot)

| Username                        | Password   | Role   | Scope                        |
|---------------------------------|------------|--------|------------------------------|
| `admin@modernledger.com`        | `admin123` | ADMIN  | full system                  |
| `elena.vance@modernledger.com`  | `member123`| MEMBER | all client operations        |
| `client@apexhorizon.com`        | `client123`| CLIENT | scoped to Apex Horizon Capital |

### Obtain a token

```bash
curl -s -X POST http://localhost:8080/api/v1/auth/token \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin@modernledger.com","password":"admin123"}'
```

Every protected endpoint expects `Authorization: Bearer <access_token>`.

## API surface

| Method | Path                                | Roles                | Purpose                                        |
|--------|-------------------------------------|----------------------|------------------------------------------------|
| POST   | `/api/v1/auth/token`                | public               | Issue JWT access + refresh tokens              |
| POST   | `/api/v1/auth/register`             | public               | Register a user                                |
| GET    | `/api/v1/auth/me`                   | any                  | Current principal & roles                      |
| GET    | `/api/v1/ledger/entries`            | any (CLIENT scoped)  | Ledger entries (CLIENT sees own + cash flow)   |
| GET    | `/api/v1/ledger/summary`            | any                  | Debit/credit balance invariant summary         |
| POST   | `/api/v1/ledger/entries/double-entry` | ADMIN, MEMBER     | Post balanced double-entry (GAAP invariant)    |
| PATCH  | `/api/v1/ledger/entries/{id}/status`| ADMIN, MEMBER        | Change entry status                            |
| DELETE | `/api/v1/ledger/entries/{id}`       | ADMIN                | Delete entry                                   |
| POST   | `/api/v1/ledger/query-jsonb`        | ADMIN, MEMBER        | JSONB containment query (`metadata @> ?`)      |
| GET    | `/api/v1/ledger/by-department`      | any                  | JSONB `->>'department'` extraction query       |
| GET    | `/api/v1/ledger/cost-center-total`  | any                  | JSONB aggregation per cost center              |
| GET    | `/api/v1/ledger/high-value-line-items` | ADMIN, MEMBER    | `jsonb_array_elements` unnest query            |
| GET    | `/api/v1/reconcile/feed`            | any                  | Bank feed transactions                         |
| POST   | `/api/v1/reconcile/match`           | ADMIN, MEMBER        | Match feed item to ledger entry                |
| POST   | `/api/v1/reconcile/batch`           | ADMIN, MEMBER        | Batch auto-reconciliation commit               |
| GET    | `/api/v1/reconcile/insights`        | any                  | AI copilot insights                            |
| PATCH  | `/api/v1/reconcile/insights/{id}/resolve` | ADMIN, MEMBER  | Resolve an insight                             |
| GET/POST/PUT/DELETE | `/api/v1/invoices/**` | role based           | Invoice CRUD, `/pay`, `/duplicate`, `/status`  |
| GET/POST/PUT/DELETE | `/api/v1/portfolio/**`| role based           | Portfolio CRUD, `/rebalance`                   |
| GET    | `/api/v1/admin/**`                  | ADMIN                | Clients, members, RBAC rights, presets, alert rules, waiting list |
| POST   | `/api/v1/postgres/jsonb-query`      | ADMIN, MEMBER        | Ad-hoc JSONB containment lab query             |
| GET    | `/api/v1/postgres/stats`            | ADMIN, MEMBER        | Database product + JSONB column introspection  |
| GET    | `/health`                           | public               | Service + engine banner                        |

## PostgreSQL JSONB highlights

- `ledger_entries.metadata`, `invoices.items` / `payload`, `members.rights`,
  `alert_rules.notification_channels`, `bank_feed.metadata` are native `jsonb` columns.
- `ix_ledger_metadata_gin` GIN index backs the containment endpoint:
  `WHERE metadata @> cast(:criteria AS jsonb)`.
- Aggregations and unnesting run fully in PostgreSQL
  (`metadata->>'cost_center'`, `jsonb_array_elements(metadata->'line_items')`).

## Deviations from the Code Hub preview

The React Code Hub displays a stylistic preview of this service. Differences in the
implemented version:

- No Lombok: entities use explicit accessors (records already cover DTOs).
- No `--enable-preview` compiler flag: only stable Java 25 language features are used.
- OAuth2 client/resource-server starters were dropped in favor of the dedicated
  JJWT filter (no external issuer round-trip at boot).
- Status `DRAFT` added to `TransactionStatus`, and roles align with the frontend
  (`ADMIN`, `MEMBER`, `CLIENT`) instead of `ACCOUNTANT`.

## Rate limiting

Declarative sliding-window rate limiting via the `@RateLimited` annotation
(`ratelimit` package, no external dependencies):

- `limit` / `windowSeconds` — requests permitted per window
- `key` — `IP`, `USER` (falls back to IP when unauthenticated), or `GLOBAL`
- `bucket` — shares one counter across handlers when set

Enforced by `RateLimitInterceptor` on `/api/**`; method-level annotations
override type-level ones. Responses carry `X-RateLimit-Limit`,
`X-RateLimit-Remaining`, and `X-RateLimit-Policy`; breaches get HTTP 429 with
a `Retry-After` header. Currently applied: `POST /api/v1/auth/token`
(5/min per IP), `POST /api/v1/auth/register` (3/5min per IP), and a 60/min
per-user default on the auth controller. State is in-memory per JVM (idle
buckets are swept automatically); move the store to Redis if you scale to
multiple replicas. Toggle with `ledger.rate-limit.enabled`.

## Configuration

Environment variables: `DB_HOST`, `DB_PORT` (implicit in URL), `DB_NAME`, `DB_USER`,
`DB_PASSWORD`, `JWT_SECRET`, `CORS_ORIGINS`. See `src/main/resources/application.yml`.
