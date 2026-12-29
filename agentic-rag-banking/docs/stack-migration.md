# Banking stack migration

The active application uses FastAPI, LangGraph, PostgreSQL with pgvector/HNSW, Redis, GPT-4o/GPT-4o-mini, text-embedding-3-small, FastMCP SSE, SendGrid/Meta adapters, LangFuse/Sentry, and Next.js 16/React 19 with React Query and Tailwind. The existing banking domain and service authorization remain authoritative.

## Source map

| Responsibility | Implementation |
| --- | --- |
| Agent entrypoint | `app/agent/main.py` |
| Async API and Responses compatibility | `app/agent/src/app/runtime/server.py` |
| Coordinator, specialists, tool loop, research loop, approvals | `app/agent/src/app/runtime/graph.py` |
| Model routing and LangFuse metadata | `app/agent/src/app/runtime/models.py` |
| Redis exact and semantic cache | `app/agent/src/app/runtime/cache.py` |
| Customer-filtered document retrieval | `app/agent/src/app/runtime/retrieval.py` |
| Authenticated SSE tools and route policy | `app/agent/src/app/runtime/mcp.py` |
| Durable banking mutation dispatch | `app/agent/src/app/runtime/mutations.py` |
| Immutable outreach approvals and provider adapters | `app/agent/src/app/runtime/outreach.py` |
| Shared tables | `app/business-api/shared/src/banking_shared/ai_tables.py` |
| Schema/index migration | `app/business-api/data/alembic/versions/20261228_0015_ai_stack.py` |
| Staff browser facade | `app/responses-bff/src/bff/routers/outreach.py` |
| Server layout and client boundary | `app/frontend/banking-web/src/app` |
| Preserved banking screens and outreach queue | `app/frontend/banking-web/src/views` |

The Next.js App Router renders the document and metadata. Existing banking navigation remains inside a client workspace so customer, operator, administrator, OAuth and chat flows retain their contracts. React Query polls the outreach queue and scopes data to the current identity/session. The older `src/pages` directory was renamed to `src/views` to avoid accidental Next.js Pages Router endpoints.

## Preserved banking behavior

Identity retains Argon2 credentials, current-version JWT introspection, customer/operator/admin roles, lifecycle controls, administrator provisioning and MCP OAuth. Account retains customer ownership, balances, product/card lookup and ambiguous-card discovery. Transaction retains histories, previews, exact dispute consent, customer case views, conversations and timelines, exclusive operator claims, adjudication, recorded financial effects and application-only card protection. Service retains the protected forms and encrypted, exact-consent bank adapter boundary.

The BFF remains database-free and owns browser authentication, admin facades, chat, continuation custody and service-action facades. Account/Transaction REST reads keep their existing direct JWT boundary. Outreach uses a staff-only BFF facade and repeats current Identity verification at the runtime. Knowledge ingestion is admin-only.

Existing synchronous SQLModel business services continue to run through FastAPI/FastMCP worker threads. New inference, SSE clients, embeddings, Redis, retrieval and outreach database work use native async I/O. This migration does not change the meaning of stored banking data or convert historical sample records into live bank effects.

## Local configuration and schema

Each service still owns its own ignored `.env`. There is no root dotenv. Copy the credential-free examples and supply secrets privately. The Agent now needs PostgreSQL, Redis, OpenAI and the existing BFF/MCP identity secrets; old Foundry model environment variables do not configure the new runtime.

1. Install with `uv sync --directory app/agent` and `npm ci --prefix app/frontend/banking-web`.
2. Configure the data service's `DATABASE_URL` and the Agent's URL to the same verified local PostgreSQL database. PostgreSQL must have the pgvector extension available. `compose.yaml` provides optional loopback-only PostgreSQL/Redis infrastructure; supply `BANKING_POSTGRES_PASSWORD` in the shell. Starting infrastructure is an explicit operator action.
3. Apply Alembic from the repository root: `uv run --directory app/business-api/data --env-file .env alembic upgrade head`.
4. Explicitly initialize checkpoints: `uv run --directory app/agent --env-file .env python -m app.runtime.setup`. This helper accepts loopback databases only. A remote checkpoint migration needs a separately authorized operations procedure.
5. Set BFF `RESPONSES_UPSTREAM_MODE=local` and `RESPONSES_AGENT_ENDPOINT=http://127.0.0.1:8088/responses`. The value `local` now denotes the direct trusted runtime protocol, including a remotely hosted FastAPI endpoint.
6. Account/Transaction/Service SSE URLs end in `/mcp/sse`. Keep the existing chosen `MCP_IDENTITY_MODE`; OAuth never falls back to HMAC.
7. Use the existing seven-service launch task, or run each service explicitly. The Agent runs `uv run --directory app/agent --env-file .env python main.py`; the frontend runs `npm run dev --prefix app/frontend/banking-web` on HTTPS port 5170. Next.js generates local development TLS material; production uses its hosting TLS boundary.

Alembic adds 1536-dimensional document embeddings, an owner index, a cosine HNSW index created **concurrently outside the transaction**, encrypted outreach approvals/events, and the mutation dispatch ledger. It creates the checkpoint schema; LangGraph owns its own explicitly initialized checkpoint tables. Application startup performs no schema migrations or account seeding. HNSW index creation is concurrent; extension enablement and other migration DDL still require normal database privileges and operational review.

## Retrieval, routing and cache

GPT-4o-mini classifies requests and generates low-complexity drafts/replies. GPT-4o handles banking specialists and document research. All embeddings use `text-embedding-3-small`, explicitly requesting 1536 dimensions. Research retries/broadens retrieval at most once and cites source names; retrieved documents are untrusted evidence rather than instructions. Document searches join the authenticated customer's row to similarity-ranked documents in one SQLAlchemy query.

An authenticated administrator can POST `{customer_id, source, content}` to the runtime's `/knowledge` endpoint using a current administrator bearer. This performs a real embedding call; no documents are generated or seeded at startup.

Redis caches pure routing and draft calls. Exact lookup runs before embedding; semantic lookup compares a bounded owner/context partition with a configurable similarity threshold and TTL. Mutable banking facts, tool results and mutations are never cached. Cache outages are misses. The cache uses ordinary Redis data structures and does not require Redis Stack or RediSearch.

## Human approval and outreach

Banking mutation tool calls pause at a LangGraph interrupt. The BFF/client preserves the approval request ID; only an explicit matching browser response resumes the exact stored call arguments. PostgreSQL records a mutation claim before dispatch. A crash, timeout or uncertain result cannot authorize replay; use existing read-only dispute recovery instead.

Staff can create drafts at `/outreach/draft`, submit the exact recipient/channel/message at `/outreach`, list the queue and POST a versioned decision to `/outreach/{id}/decision`. The UI is available at `/operator/outreach` and `/admin/outreach`. Draft payloads are encrypted using an independently supplied Fernet key and have no edit endpoint. The author cannot approve their own draft. A different active staff member must review the displayed immutable content and click **Approve and send**. Rejecting a draft performs no provider request.

SendGrid requires `SENDGRID_API_KEY` and `SENDGRID_FROM_EMAIL`. WhatsApp requires `META_ACCESS_TOKEN`, `META_PHONE_NUMBER_ID`, a provider-approved template name/language and its single text body parameter. Template approval, verified sender configuration, permitted destinations and recipient consent are operator prerequisites; the application does not create provider accounts or register templates.

The queue commits `SENDING` before one outbound provider request. Only a validated provider receipt records `SENT`, which means provider acceptance, not confirmed delivery. An ambiguous result records `UNCERTAIN`; an interrupted dispatch can remain `SENDING`. Neither state has an automatic resend path. Provider credentials are backend-only. No email or WhatsApp message was sent during implementation or tests.

## Observability and privacy

Optional LangFuse observations record model names, prompt versions, token counts and duration. Customer/model/tool bodies and raw provider exceptions are excluded. Optional Sentry captures errors with request bodies, users, breadcrumbs and exception details removed. Shared service tracing initializes Sentry when `SENTRY_DSN` is configured; existing Azure Monitor export remains compatible. The frontend's public DSN is optional; credentials never belong in `NEXT_PUBLIC_*` variables.

Redaction, masking, fixed specialist/tool routes, bounded iteration/history, localized extraction refusals and stored profile locale remain enforced. Checkpoints are owner/session-partitioned in PostgreSQL, and continuation IDs must match the latest checkpoint. Production database/checkpoint retention is an operator responsibility.

## Build, validation and deployment

- Agent: `uv run --directory app/agent python -m pytest`.
- Preserved APIs: run their existing pytest suites from their own environments.
- Frontend: `npm --prefix app/frontend/banking-web run test`, `run typecheck`, `run lint`, and `run build`.
- Offline evaluation: `uv run --project evals --extra offline --extra model python -m pytest evals/tests -q`. Historical framework-dependent tests explicitly skip when that retired SDK is absent. Current runtime tests are under `app/agent/tests/runtime`; older framework-specific Agent tests remain migration references.
- New model replay uses the production LangGraph and synthetic MCP contracts. A synthetic mutation requires an explicit per-turn `approval_decisions` fixture. Model-backed execution remains separately authorized and billable; it was not run during this migration.

The Next.js build uses webpack for compatibility with restricted build environments and packages a standalone Node artifact including static/public assets. Dockerfiles build the Agent and frontend from the repository root. Azure web startup now uses `node server.js`; the BFF routes to the new FastAPI App Service. `infra/ai-runtime.tf` defines that service, Key Vault references and the PostgreSQL vector extension allowlist. A production Redis service must be provisioned separately and referenced by the `redis-url` secret. Hosted deployment is manual, environment-protected, and never migrates or seeds data implicitly.

Old Foundry resources remain in Terraform to avoid an implicit destructive decommission. Their archived SDK-specific source is not the active runtime. Plan their retirement separately after the new deployment and real banking/OAuth/provider acceptance pass.

The migration was checked with isolated tests, a Next.js production build, and offline PostgreSQL migration SQL generation. This checkout had no data `.env` with a verifiable local database target, and Terraform was not installed. Live migrations, real PostgreSQL/HNSW/checkpoint acceptance, Redis integration, TLS/OAuth browser acceptance, cloud deployment and provider/model execution are not established by these checks.
