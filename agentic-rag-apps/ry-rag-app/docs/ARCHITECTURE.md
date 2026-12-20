# Ry-rag Architecture

Ry-rag is a self-hosted assistant for engineering teams: a RAG agent that answers from the team's own documents with citations, and a deep agent that plans multi-step work and delegates each step to sandboxed subagents. This document maps how the codebase is organized and how the pieces fit together.

## 1. High-level overview

Two agents sit over one document store, served by a FastAPI application:

```
                        ┌──────────────────────────────────────────┐
                        │                Browser UI                │
                        │        (HTML/CSS/JS, no build step)      │
                        └───────────────────┬──────────────────────┘
                                            │ HTTP / SSE
                        ┌───────────────────┴──────────────────────┐
                        │       app/server (FastAPI, Uvicorn)      │
                        │  routes · IAM-style security · stores ·  │
                        │  builders · config · static files        │
                        └───────┬──────────────────────┬───────────┘
                                │                      │
                 ┌──────────────┴───────┐   ┌──────────┴───────────┐
                 │ app/intelligence     │   │  db (SQLAlchemy 2,   │
                 │ agents · models ·    │   │  SQLite/PostgreSQL,  │
                 │ memory · tools ·     │   │  Alembic migrations) │
                 │ sandboxes · security │   └──────────────────────┘
                 │ loaders · web ·      │
                 │ tracing              │
                 └──────┬───────┬───────┘
                        │       │
              ┌─────────┘       └──────────┐
              ▼                            ▼
     Ollama (local) /              Sandbox pool
     Amazon Bedrock (AWS)          (Docker local / Lambda AWS)
```

- **`app/intelligence/`** — the agent framework. It has no knowledge of HTTP or databases: agents, model clients, memory, vector search, tools, sandboxes, security detectors, document loaders, web access, tracing.
- **`app/server/`** — the FastAPI application: routes, IAM-style security, conversation and document stores, builders that assemble the agents, configuration, the browser interface.
- **`db/`** — database engines, tables and Alembic migrations. It never imports `app/`.
- **`tests/`** — unit tests with fakes from `tests/fixtures/`, plus live evaluations of both agents.
- **`deploy/`** — Terraform root modules and modules, Dockerfiles, the release definition and pipeline scripts.

Roughly 19,000 lines of Python in 560 files, one class per file, plus a plain HTML/CSS/JavaScript interface with no build step.

## 2. The intelligence layer (`app/intelligence/`)

Every replaceable part is an abstract base class with concrete implementations, built by a factory from an enum reading a registry kept in a file of its own.

| Package | Contents |
|---|---|
| `agents/` | The two agents: `rag_agent/` and `deep_agent/`, plus agent-to-agent interaction (`a2a_interaction/`) and shared `prompts/` management |
| `model/` | Model abstraction: `model_clients/` (Ollama via the `ollama` package, Amazon Bedrock via boto3), `model_embeddings/`, `model_foundation/` (role-to-model map) |
| `memory/` | `short_term_memory/` (context window with expand/flatten/shrink/slide/summarize/truncate operations and policies) and `vector_db_memory/` (entries, metadata, hybrid/keyword/semantic search, rerank, deduplicate, plus search algorithms: brute force, HNSW, A*, beam, greedy, hill-climbing, IDA*, BFS, DFS, DLS, IDS, UCS) |
| `messages/` | Immutable message records: AI, human, system, tool; tool calls (valid and invalid); usage metadata; factory |
| `middleware/` | Context-window middleware: sliding window and summarization |
| `outputs/` | Structured output types (text, JSON, list, classification, structured) and their parsers |
| `sandbox/` | Sandbox pools (Docker, Lambda, in-memory) and slot/environment machinery; commands execute inside isolated containers or a Lambda function |
| `security/` | Security monitor and prompt detectors: jailbreaking, poisoning, prompt injection; verdicts and factory |
| `tools/` | Tool registry and executor; tools for searching documents, searching the workspace, web search and fetch, file list/read/write/edit, writing and running tests, and the A2A message worker |
| `loaders/` | Document loaders: PDF (pypdf), Word (python-docx), HTML, plain text; a type resolver picks one by input |
| `web/` | Web fetcher with an address guard (private and metadata addresses refused) and web search: DuckDuckGo (local) or Tavily (AWS), with throttling |
| `tracing/` | Trace events, tracing context, tracing service (with a null implementation when nobody listens); every model call, tool call and sandbox command is traced |
| `middleware/` | Context window middleware (sliding window, summarization) |

### 2.1 The RAG agent (`agents/rag_agent/`)

A pipeline of layers over a shared `RagContext`, selected by a policy:

| Layer | What it does |
|---|---|
| Query | Rewrites a follow-up into a standalone question from the conversation |
| Retrieval | Hybrid search: embedding similarity and BM25 fused by reciprocal rank; the question and its rewrite are searched and fused into 12 candidates |
| Security | Inspects the question for jailbreaking, earlier answers and candidates for poisoning |
| Reranking | The model scores every candidate 0–10 in one structured call; ≥4 kept, at most 4 |
| Generation | Streams the answer from the kept passages with `[n]` citations; with no passage left, answers as a general assistant and says so |

**Ingestion** (`rag_indexer.py`, `rag_chunkers/`, `rag_metadata/`): a loader extracts text; the semantic chunker (text-tiling scoring, A* search over cut positions) cuts where the topic changes, keeping chunks between 200 and 800 characters; each chunk is embedded and enriched with position, headings, nearest general topic (topic register) and keywords; stored with its vector in `knowledge_chunks`.

### 2.2 The deep agent (`agents/deep_agent/`)

An `OperationPipeline` of layers over an `OperationContext`:

| Layer | What it does |
|---|---|
| Security | Inspects the request for jailbreaking and earlier answers for poisoning |
| Planning | One structured call turns the request into at most four steps, each assigned to a subagent type |
| Decomposition | Makes each step a task that also carries the original request |
| Subagents | Runs each task in its own sandbox slot, as a ReAct loop of at most six turns |
| Merging | Streams the final answer from the reports and the system's own probes |

Subagent types and their tools (each gets only the tools its job needs):

| Subagent | Tools |
|---|---|
| RESEARCH | search the documents, search the workspace, web search, fetch a page |
| CODE | list, read, write and edit files |
| TEST | list and read files, write tests, run tests |
| REVIEW | list, read and search files |

**Probes** (`operation_subagents/operation_subagent_probes/`) record facts independently of the model: which files were created or changed, whether tests pass when the system reruns them, which pages and documents were read. **A2A interaction**: TEST and REVIEW can send up to two messages to the CODE subagent; on Docker the message travels over a network created for that exchange alone (port 4747, one-shot socket scripts inside the containers).

## 3. The server layer (`app/server/`)

- **`server.py` / `server_lifespan.py`** — creates the FastAPI app and, in the lifespan: reads `Config.from_environment`, starts the database and stores, builds the model client, RAG indexer, web fetcher and search, installs security (identity store, password hasher, token secret, admin bootstrap), and starts the sandbox pool (10 slots). Everything is torn down in reverse on shutdown. State lives on `app.state`.
- **`routes/`** — `health`, `auth` (PyJWT session tokens in an HttpOnly cookie, scrypt password hashes), `iam` (users and policies), `session` (conversations), `chat` (SSE answer streaming), `knowledge` (document upload), each behind a `route_guard` and a `trace_stream` for live tracing in the browser.
- **`builders/`** — dependency injection: agent, database, model client, RAG agent, RAG indexer, sandbox, security, topic register and web search builders assemble each agent from its model, tools, memory and sandbox pool. Nothing creates its own dependencies, so tests pass fakes instead.
- **`config.py`** — the single place that reads the environment or Secrets Manager; a frozen Pydantic model (see Setup for the variables).
- **`chat_sessions/`, `knowledge/`, `security/`, `requests/`** — the SQL-backed conversation store, document store, IAM-style identity/access model and request context.
- **`static/`, `static_files/`** — the no-build browser interface (marked and DOMPurify render answers).

## 4. Data model (`db/`)

SQLAlchemy 2 over SQLite locally and PostgreSQL (psycopg 3) on RDS, migrated with Alembic. Five tables:

| Table | Holds |
|---|---|
| `identity_entities` | Users and their password hashes |
| `identity_access_resource_policies` | IAM-style resource policies |
| `chat_sessions` | Conversations |
| `knowledge_documents` | Uploaded documents per owner |
| `knowledge_chunks` | Embedded chunks with metadata and vectors |

`db/` never imports `app/`; column types include a `float32_vector` and a JSON document type.

## 5. Configuration

`Config` is a frozen Pydantic model built from `RY-RAG_*` environment variables locally, and from AWS Secrets Manager on AWS (`RY-RAG_APP_SECRET_ID` carries `token_secret`, `admin_username`, `admin_password`, `tavily_api_key`). `ConfigEnvironment` (local/dev/staging/prod) maps to a `ConfigPlatform` (LOCAL/AWS). See [SETUP.md](SETUP.md) for the full variable list.

## 6. Deployment view

**Locally** (Docker Desktop): two Terraform-managed containers — PostgreSQL (own network, published 5432) and the app (own network, published 8000 on 127.0.0.1). Models are served by Ollama on the host (`http://host.docker.internal:11434`) or Bedrock. The app container mounts the host's Docker socket to drive the sandbox compose project: ten slot containers on an isolated internal network (ICC disabled, 512 MiB / 1 CPU / 256 pids each), entered via `docker exec`.

**On AWS** (one account, three environments — dev, staging, prod — in `eu-central-1`): users reach the app over HTTPS through Route 53 and an ALB in public subnets; the FastAPI app runs as an ECS task on Graviton in private subnets, next to RDS PostgreSQL and the Lambda sandbox function, which has no network access of its own. Models are called on Bedrock, secrets come from Secrets Manager, images from ECR, logs to CloudWatch; the only way out to the internet is through NAT, used for web research. Canary deployments (10% for five minutes) roll back on server errors or unhealthy tasks.

## 7. Testing

- **Unit** (`tests/unit/`, ~1,600 tests, five seconds): no network, models or containers; fakes from `tests/fixtures/` rather than mocks. Mirrors the package structure.
- **Evals** (`tests/evals/`, marked `evals`, excluded by default): live end-to-end evaluations of both agents against local Ollama and Docker, scored by objective checks and a larger model as judge.
- **CI**: pre-commit hooks and GitHub Actions run the tests, Terraform fmt/validate, tflint, terraform-docs and Checkov.

## 8. Patterns in use

- **Abstract base and implementations** — model clients, sandbox pools, stores, chunkers, search algorithms, security detectors.
- **Factory and registry** — 23 factories build implementations from an enum, each reading a registry file; adding one is a new class plus a registry entry.
- **Pipeline over a shared context** — the deep agent, the RAG agent, request security and document ingestion each run a sequence of layers reading and writing one context object; a policy object decides which layers run.
- **Dependency injection** — builders in `app/server/builders/` assemble agents; tests pass fakes.
- **Null object and observer** — components always hold a tracer; a null tracer stands in when nobody listens, and subscribers receive events as they happen.
