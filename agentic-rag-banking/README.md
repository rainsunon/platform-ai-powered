# Banking Assistant

A banking workspace for owned account/card inquiries, transaction histories, consented disputes, operator review, protected service requests and human-reviewed outreach. The project extends Microsoft's public [banking assistant sample](https://github.com/Azure-Samples/agent-openai-python-banking-assistant).

The application uses **FastAPI + LangGraph**, **PostgreSQL/pgvector with HNSW**, **Redis semantic caching**, **GPT-4o/GPT-4o-mini**, **text-embedding-3-small**, **FastMCP over SSE**, **SendGrid/Meta Cloud API**, **LangFuse/Sentry**, and **Next.js 16 + React 19 + React Query + Tailwind**.

Existing banking ownership, current-Identity checks, customer consent, exclusive operator claims, recorded effects, localization and the database-free browser BFF remain authoritative. Banking sample data does not establish live bank or processor integration. All outreach requires an independent human review before a provider request.

See the [architecture](ARCHITECTURE.md) and [configuration, migration and verification guide](docs/stack-migration.md) before starting the application. The guide identifies source files, required services/secrets, commands and outstanding runtime acceptance checks.

## Components

| Component | Location | Local port |
| --- | --- | --- |
| Identity, credentials and OAuth | `app/business-api/identity` | 8091 HTTPS |
| Account REST/SSE tools | `app/business-api/account` | 8070 |
| Transaction REST/SSE tools | `app/business-api/transaction` | 8071 |
| Protected service actions/SSE tools | `app/business-api/service` | 8072 |
| FastAPI/LangGraph runtime | `app/agent` | 8088 |
| Database-free browser BFF | `app/responses-bff` | 8080 |
| Next.js banking workspace | `app/frontend/banking-web` | 5170 HTTPS |
| Shared schema and migrations | `app/business-api/shared`, `app/business-api/data` | PostgreSQL |

Every service owns its own ignored `.env`. Copy its `.env.example` and supply credentials privately. PostgreSQL and Redis can be supplied locally using the optional `compose.yaml`. Starting services, loading customer data, provisioning accounts, running model calls and deploying are explicit operations; none occurs during application import.

## Validation

```sh
uv run --directory app/agent python -m pytest
npm --prefix app/frontend/banking-web run test
npm --prefix app/frontend/banking-web run typecheck
npm --prefix app/frontend/banking-web run lint
npm --prefix app/frontend/banking-web run build
```

Run each business API's existing pytest suite in its own environment. Offline evaluations remain under `evals`; active Agent tests are under `app/agent/tests/runtime`. Older Agent Framework/Foundry implementation tests remain historical migration references and do not validate the new runtime.

A successful isolated test/build does not prove live database, model, OAuth, telemetry ingestion, bank adapter, messaging delivery or cloud deployment acceptance. See the [migration guide](docs/stack-migration.md) for those boundaries.
