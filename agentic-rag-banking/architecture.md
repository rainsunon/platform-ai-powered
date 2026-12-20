# Agentic RAG for Banking — Architecture

## 1. Overview

`agentic-rag-banking` is an agentic Retrieval-Augmented Generation (RAG) platform for
banking use cases (compliance Q&A, product policy questions, support knowledge base).
It combines **LangGraph** for agent orchestration, **pgvector** (PostgreSQL) for vector
storage and hybrid retrieval, **LangChain** for embeddings/document tooling, and
**FastAPI** for the serving layer.

Agentic behavior means the system does not blindly stuff retrieved chunks into a prompt.
Instead, a graph of specialized nodes decides **what to retrieve, whether the retrieved
evidence is good enough, whether to rewrite the query, when to stop, and whether the
final answer is safe to return** — with PII and safety guardrails at both the input and
output boundaries.

## 2. Goals & Non-Goals

**Goals**
- Accurate, grounded answers over banking policy/compliance documents with citations.
- Agentic control loop: route → retrieve → grade → rewrite → synthesize → verify.
- Confidentiality by design: PII detection, masking, and blocking at the boundaries.
- Prompt-injection and jailbreak defense on retrieved content and user input.
- Auditable responses (every answer traceable to source chunks + graph run trace).
- Production-ready serving: async FastAPI, health/readiness, stateless API pods.

**Non-Goals**
- Training or fine-tuning models.
- Real-time transaction processing or core-banking integration.
- Multi-tenant per-tenant vector indexes (single-tenant in v1; schema supports row-level
  `tenant_id` filtering for future multi-tenancy).

## 3. High-Level Architecture

```
                            ┌─────────────────────────────────────────────┐
                            │                  Clients                    │
                            │   (Web app / Support console / Internal)    │
                            └──────────────────────┬──────────────────────┘
                                                   │ HTTPS / REST / SSE
                                                   ▼
                            ┌─────────────────────────────────────────────┐
                            │                FastAPI Layer                │
                            │  • POST /api/v1/query  (RAG ask)            │
                            │  • POST /api/v1/ingest  (doc upload)        │
                            │  • GET  /health, /ready                    │
                            │  • AuthN (JWT/OAuth2) · rate limiting       │
                            │  • Request/response guardrail hooks         │
                            └──────────────────────┬──────────────────────┘
                                                   │
                     ┌─────────────────────────────┴─────────────────────────────┐
                     │                    LangGraph Orchestrator                  │
                     │                                                           │
                     │   ┌────────┐    ┌──────────┐    ┌─────────┐    ┌────────┐ │
                     │   │ INPUT  │───▶│ ROUTER   │───▶│RETRIEVE │───▶│ GRADER │ │
                     │   │GUARD   │    │(intent + │    │(hybrid: │    │(relev- │ │
                     │   │(PII +  │    │ tool     │    │ vector  │    │ ance + │ │
                     │   │ inject)│    │ routing) │    │ + SQL)  │    │halluc.)│ │
                     │   └────────┘    └──────────┘    └─────────┘    └───┬────┘ │
                     │        │                                          │      │
                     │        │            ┌──────────┐   irrelevant     │      │
                     │        │            │ REWRITER │◀─────────────────┘      │
                     │        │            │ (query   │  (bounded retries)      │
                     │        │            │  reform) │────────┐                │
                     │        │            └──────────┘        ▼                │
                     │        │                          ┌──────────┐           │
                     │        │                          │SYNTHESIZE│           │
                     │        │                          │ (grounded│           │
                     │        │                          │  answer) │           │
                     │        │                          └────┬─────┘           │
                     │        ▼                               ▼                 │
                     │   ┌──────────┐                  ┌────────────┐           │
                     │   │ REFUSE / │◀─────────────────│   OUTPUT   │           │
                     │   │ SANITIZE │                  │  GUARDRAIL │           │
                     │   └──────────┘                  │ (PII, rules│           │
                     │                                 │  citations)│          │
                     │                                 └────────────┘          │
                     └───────────────────────────────────────────────────────────┘
                                                   │
              ┌──────────────────┬─────────────────┼──────────────────┐
              ▼                  ▼                 ▼                  ▼
     ┌────────────────┐  ┌──────────────┐  ┌───────────────┐  ┌─────────────┐
     │  PostgreSQL +  │  │ LLM Provider │  │ Embeddings    │  │ Observability│
     │    pgvector    │  │ (chat + tool │  │  model        │  │ (OpenTelemetry│
     │ docs, chunks,  │  │  calls)      │  │               │  │  + traces/logs)│
     │ traces, audit  │  └──────────────┘  └───────────────┘  └─────────────┘
     └────────────────┘
```

## 4. Components

### 4.1 FastAPI Serving Layer (`app/`)
- **Endpoints**: `/api/v1/query` (RAG question), `/api/v1/ingest` (document upload,
  admin role), `/api/v1/feedback` (thumbs up/down for eval loop), `/health`, `/ready`.
- Async request handling; LangGraph invoked in a thread executor off the event loop.
- Middleware: authentication (OAuth2/JWT), rate limiting, request ID propagation,
  structured access logging.
- **Guardrail hooks**: every request passes the input guardrail before entering the
  graph; every response passes the output guardrail before serialization.

### 4.2 LangGraph Orchestrator (`app/graph/`)
A stateful, cyclic `StateGraph` with typed state (`GraphState`) and these nodes:

| Node | Responsibility |
|---|---|
| `input_guard` | PII detection/masking, prompt-injection & jailbreak screening, topic allowlist |
| `router` | Classifies intent and routes: knowledge RAG vs. structured-data query vs. refusal |
| `retrieve` | Hybrid retrieval: pgvector semantic search + full-text (tsvector) rerank |
| `grader` | Grades each document for relevance (LLM structured output); if all irrelevant → rewrite loop |
| `rewriter` | Reformulates the query; bounded retry (max 2) before giving up |
| `synthesize` | Grounded generation with citations; refuses to answer beyond evidence |
| `output_guard` | PII scrubbing, banned-advice rules, citation verification, hallucination spot-check |
| `finalize` | Assembles answer + citations + trace metadata; persists audit record |

Edges implement the control flow: `router → retrieve ⇄ grade → rewrite → retrieve` (loop
with retry counter), `grade → synthesize → output_guard → END`, and short-circuit
refusals from either guardrail.

### 4.3 Data Layer — PostgreSQL + pgvector (`app/db/`)
Single Postgres instance serves three roles:
1. **Vector store**: `documents` (source metadata, ACL) and `chunks` tables; embeddings
   as `vector(1536)` columns (matching `text-embedding-3-small`); HNSW index for ANN
   search; `tsvector` column for BM25-ish
   lexical search via `to_tsquery`; hybrid score merge in SQL.
2. **Audit store**: every query, decision path, and answer stored for compliance
   (`audit_log` table with user, question hash, citations, timestamps).
3. **Trace store**: LangGraph state snapshots for debugging and evaluation.

Documents are chunked with LangChain `RecursiveCharacterTextSplitter` (token-aware
via tiktoken `cl100k_base`, 500-token chunks with 80-token overlap, paragraph
boundary preserving), embedded, and tagged with metadata (source, doc_type,
effective_date, sensitivity, tenant_id).

### 4.4 Guardrails & PII (`app/guardrails/`)
Layered defense (defense-in-depth):

- **Input guardrail (pre-graph)**
  - PII detection (regex + NER model, e.g. Presidio-style) for account numbers, PANs,
    SSN/national IDs, emails, phone numbers.
  - Policy: PII is either masked (reversible via token vault) or the request is
    rejected with a 4xx — configurable per endpoint.
  - Prompt-injection and jailbreak classifiers (keyword + heuristics + LLM judge).
  - Topic allowlist: banking-related intents only.
- **Retrieval-content guardrail**: retrieved chunks are treated as untrusted data —
    they are never executed as instructions; obvious injection markers in documents are
    flagged; sensitivity labels checked against user entitlements.
- **Output guardrail (post-synthesis)**
  - PII scrubbing (if the model echoes input PII or leaks other customers' data).
  - Prohibited-content rules: no financial advice that bypasses policy, no
    instructions for fraud, confidence/disclosure rules.
  - Citation check: every factual sentence must map to a retrieved chunk ID;
    unsupported claims are dropped or the answer is downgraded to a refusal.

### 4.5 Ingestion Pipeline (`app/ingest/`)
Async pipeline: upload → virus/type check → text extraction (PDF/DOCX/HTML) →
PII tagging (sensitivity labels, no masking at rest — data at rest is encrypted) →
chunking → embedding → upsert into pgvector with metadata + ACL. Ingestion is
idempotent (content-hash dedup).

### 4.6 Observability (`app/observability/`)
- OpenTelemetry spans per graph node; traces exported to OTLP endpoint.
- Structured JSON logs with request IDs; no PII in logs (guardrail-verified).
- Metrics: retrieval relevance rate, rewrite-loop rate, refusal rate, latency
  percentiles, guardrail trip counts.

## 5. Data Flow (Happy Path)

1. Client sends `POST /api/v1/query {"question": "..."}` with JWT.
2. AuthN middleware validates; input guardrail masks/rejects PII, screens injection.
3. Router classifies intent → knowledge RAG.
4. Retrieve node queries pgvector (top-k=8, hybrid) with metadata filters.
5. Grader scores each chunk (relevant/irrelevant + reason). Some relevant → proceed.
   None relevant and retries remain → rewriter → back to retrieve (max 2 loops).
6. Synthesize node produces a grounded answer with inline citations `[1][2]`.
7. Output guardrail scrubs PII, verifies citations, applies content rules.
8. API returns answer, citations, and trace ID; audit record persisted.

## 6. Security & Compliance Architecture

- **Confidentiality**: TLS in transit, encrypted volumes at rest, PII never logged,
  token-vault masking with short TTL, data minimization in prompts.
- **Authorization**: JWT scopes; row-level security in Postgres keyed on entitlement
  claims; document ACL filters applied inside the retrieval SQL (not post-filtering).
- **Integrity**: content hashes for ingested docs; citation verification at output.
- **Auditability**: immutable audit log (append-only) of questions, decisions, answers.
- **Blast-radius control**: guardrails fail **closed** (errors block, never pass through).

## 7. Technology Choices

| Concern | Choice | Rationale |
|---|---|---|
| Orchestration | LangGraph | First-class cyclic agent graphs, checkpointing, human-in-the-loop hooks |
| Vector store | pgvector | One database for vectors + relational + audit; HNSW; SQL joins with metadata/ACL |
| Serving | FastAPI | Async, OpenAPI docs, dependency injection, industry standard |
| Embeddings | OpenAI `text-embedding-3-small` (1536-dim, configurable) | Most widely used embedding model; native dim passed explicitly so config and model output cannot diverge |
| PII | Presidio-style detectors + regex bank | Banking-specific patterns (PAN, IBAN, account #) |
| Tracing | OpenTelemetry | Vendor-neutral |

## 8. Deployment Topology

```
[ API pods (FastAPI, stateless, N replicas) ]
        │
        ├── PostgreSQL + pgvector (managed or HA cluster, encrypted, private subnet)
        ├── LLM provider (external API via egress proxy) or self-hosted vLLM
        └── OTel collector → tracing backend
```

- Stateless API pods scale horizontally; all state lives in Postgres.
- Docker Compose for local dev; Kubernetes manifests (out of scope v1) for prod.
- Config via environment variables; secrets via secret manager, never in images.

## 9. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Prompt injection via ingested docs | Untrusted-data framing, injection classifier on chunks, content provenance labels |
| PII leakage in answers | Dual PII guardrails (input + output), fail closed, no PII in logs |
| Hallucinated answers | Grader + citation verification + refusal when evidence insufficient |
| Retrieval quality drift | Feedback endpoint, offline eval set, canary re-embedding jobs |
| LLM cost/latency spikes | Bounded retry loops, small model for grading/routing, caching of embeddings |
