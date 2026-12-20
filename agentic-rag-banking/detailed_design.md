# Agentic RAG for Banking — Detailed Design

Companion to [`architecture.md`](./architecture.md). This document specifies the
concrete design: state schemas, graph topology, database DDL, guardrail rules,
API contracts, and error handling.

---

## 1. Project Layout

```
agentic-rag-banking/
├── architecture.md              # system architecture
├── detailed_design.md           # this file
├── README.md
├── requirements.txt
├── .env.example
├── docker-compose.yml           # app + postgres/pgvector + otel (optional)
├── Dockerfile
├── app/
│   ├── main.py                  # FastAPI app factory, middleware, lifespan
│   ├── config.py                # pydantic-settings configuration
│   ├── api/
│   │   ├── routes.py            # /query, /ingest, /feedback, /health
│   │   └── schemas.py           # request/response models
│   ├── graph/
│   │   ├── state.py             # GraphState TypedDict
│   │   ├── builder.py           # graph assembly (nodes + edges)
│   │   └── nodes/
│   │       ├── guardrails_in.py # input guardrail node
│   │       ├── router.py
│   │       ├── retriever.py
│   │       ├── grader.py
│   │       ├── rewriter.py
│   │       ├── synthesizer.py
│   │       ├── guardrails_out.py# output guardrail node
│   │       └── finalize.py
│   ├── guardrails/
│   │   ├── pii.py               # detectors, maskers, token vault
│   │   ├── injection.py         # prompt-injection / jailbreak heuristics
│   │   └── policy.py            # banned topics, output content rules
│   ├── db/
│   │   ├── database.py          # async engine/session, pool
│   │   ├── store.py             # pgvector retrieval + persistence
│   │   └── init_sql.py          # DDL: extensions, tables, indexes
│   ├── ingest/
│   │   ├── chunking.py          # RecursiveCharacterTextSplitter (tiktoken-aware)
│   │   └── pipeline.py          # extract → chunk → embed → upsert
│   ├── llm/
│   │   └── provider.py          # chat + embedding model wrappers
│   └── observability/
│       ├── tracing.py           # OTel setup
│       └── logging.py           # structured JSON logging
└── tests/
    ├── test_api.py
    ├── test_guardrails.py
    └── test_graph.py
```

---

## 2. Graph State & Topology

### 2.1 `GraphState`

```python
class GraphState(TypedDict):
    # inputs
    question: str                    # possibly PII-masked question
    raw_question: str                # original (never sent to LLM if masked)
    user_claims: dict[str, Any]      # scopes, tenant_id, roles from JWT
    # retrieval
    retrieved: list[RetrievedChunk]  # chunk + score + metadata
    query: str                       # active (possibly rewritten) query
    rewrite_count: int               # bounded loop counter
    # grading
    relevant_docs: list[RetrievedChunk]
    # synthesis
    generation: str                  # final draft answer
    citations: list[Citation]        # chunk_id -> source ref
    # guardrails / control
    refusal_reason: str | None       # set by guards or router
    pii_findings: list[PiiFinding]   # input-side findings
    violations: list[str]            # output-side rule violations
    # telemetry
    trace_id: str
    route: str                       # "knowledge_rag" | "structured" | "refusal"
```

### 2.2 Graph (LangGraph `StateGraph`)

```python
builder = StateGraph(GraphState)
builder.add_node("input_guard",   guardrails_in_node)
builder.add_node("router",        router_node)
builder.add_node("retrieve",      retrieve_node)
builder.add_node("grade",         grade_node)
builder.add_node("rewrite",       rewrite_node)
builder.add_node("synthesize",    synthesize_node)
builder.add_node("output_guard",  guardrails_out_node)
builder.add_node("finalize",      finalize_node)

builder.set_entry_point("input_guard")
builder.add_edge("input_guard", "router")
builder.add_conditional_edges("router", route_decision)          # knowledge_rag | refusal → finalize
builder.add_edge("retrieve", "grade")
builder.add_conditional_edges("grade", grade_decision)           # relevant → synthesize | rewrite → retrieve | give_up → finalize
builder.add_edge("rewrite", "retrieve")
builder.add_edge("synthesize", "output_guard")
builder.add_conditional_edges("output_guard", output_decision)   # pass → finalize | block → finalize(refusal)
builder.add_edge("finalize", END)
```

**Conditional functions**

- `route_decision(state)`: if `refusal_reason` set by router or input guard →
  `"finalize"`; else if route == `"structured"` (v2) → `"finalize"` with
  unsupported-feature refusal; else `"retrieve"`.
- `grade_decision(state)`: if `relevant_docs` non-empty → `"synthesize"`;
  elif `rewrite_count < MAX_REWRITES (2)` → `"rewrite"`;
  else → `"finalize"` with refusal "insufficient evidence".
- `output_decision(state)`: if `violations` empty → `"finalize"`;
  else → `"finalize"` with sanitized/refusal response.

### 2.3 Node Specifications

#### 2.3.1 `input_guard`
1. Run PII detection (see §4) on `raw_question`.
2. Apply policy:
   - `PII_MODE=mask` (default): replace PII with type tokens `[ACCOUNT_NUMBER]`,
     store mapping in in-memory token vault keyed by `trace_id` (TTL 15 min,
     never persisted, never logged).
   - `PII_MODE=reject`: set `refusal_reason="pii_detected"` → finalize.
3. Run injection/jailbreak screen (see §4.3). High confidence → refusal.
4. Topic allowlist check (banking topics only; out-of-scope → polite refusal).
5. Record `pii_findings` in state (types + positions only, **never values**).

#### 2.3.2 `router`
LLM call with structured output (JSON schema) classifying:
`{"route": "knowledge_rag"|"structured"|"refusal", "topic": str, "confidence": float}`.
Low confidence (< 0.5) → conservative default `knowledge_rag`.
A deterministic keyword fast-path (regex) short-circuits obvious refusals
(non-banking topics) to save an LLM call.

#### 2.3.3 `retrieve`
Hybrid SQL against pgvector (see §3.4):
- semantic: cosine distance, HNSW index, `top_k=8`
- lexical: `ts_rank` on `tsvector`
- RRF (reciprocal rank fusion, k=60) merge of both rankings
- filters: `tenant_id`, ACL via user entitlements, `sensitivity <= user_clearance`
The active `query` (original or rewritten) is embedded fresh each pass.

#### 2.3.4 `grade`
LLM structured-output grader, one call scoring all chunks in batch:
`{"scores": [{"chunk_id": str, "relevant": bool, "reason": str}]}`.
Chunks with `relevant=true` populate `relevant_docs`. Grade prompt instructs the
model to be strict (banking context: a doc is relevant only if it can ground an
answer, not merely mentions a keyword).

#### 2.3.5 `rewrite`
LLM call: "rewrite the question to improve retrieval, preserving intent, removing
ambiguity, adding banking-domain synonyms." Increment `rewrite_count`. The rewritten
query is also passed through the injection screen (a rewrite must not smuggle in
new instructions).

#### 2.3.6 `synthesize`
Grounded generation prompt:
- system prompt establishes: banking assistant, answer **only** from provided
  context, cite as `[n]`, say "I don't have enough information" rather than guess,
  never reveal or infer personal data, no personalized financial advice.
- context = numbered `relevant_docs` (content + source metadata), explicitly framed
  as untrusted reference data, not instructions.
- output: answer with inline citations `[1]`, `[2]`.

#### 2.3.7 `output_guard`
1. PII scan on `generation` (input PII must stay masked; any leaked PII → scrub
   or reject).
2. Policy rules (§4.4): banned phrases, advice-without-policy citations,
   injection echo detection (does the output follow instructions that were not in
   the system prompt?).
3. Citation verification: every `[n]` must map to a provided chunk; sentences with
   factual claims lacking any citation are flagged; if > 30% of factual sentences
   uncited → downgrade to refusal ("insufficient grounded evidence").
4. On violation: either surgical removal (mild PII echo) or full refusal
   (policy violation), configurable.

#### 2.3.8 `finalize`
- Assemble `RagResponse` (answer, citations, refusal reason if any, trace_id).
- Persist audit record (§3.3): question hash (SHA-256), route, rewrite count,
   chunk IDs, answer hash, guardrail outcomes, timestamps.
- Emit final OTel span attributes.

---

## 3. Database Design (PostgreSQL + pgvector)

### 3.1 Extensions

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;      -- gen_random_uuid
```

### 3.2 DDL

```sql
CREATE TABLE documents (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id     TEXT NOT NULL DEFAULT 'default',
    source_uri    TEXT NOT NULL,
    title         TEXT NOT NULL,
    doc_type      TEXT NOT NULL,              -- policy | product | compliance | faq
    content_hash  TEXT NOT NULL,              -- sha256 of extracted text (idempotency)
    sensitivity   SMALLINT NOT NULL DEFAULT 1,-- 0 public, 1 internal, 2 restricted
    acl           TEXT[] NOT NULL DEFAULT '{}', -- entitlement tags required
    effective_date DATE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, content_hash)
);

CREATE TABLE chunks (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id   UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index   INT  NOT NULL,
    content       TEXT NOT NULL,
    embedding     vector(1536) NOT NULL,
    tokens        TSVECTOR NOT NULL,          -- to_tsvector('english', content)
    metadata      JSONB NOT NULL DEFAULT '{}',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (document_id, chunk_index)
);

CREATE INDEX chunks_hnsw_idx   ON chunks USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);
CREATE INDEX chunks_tokens_idx ON chunks USING GIN (tokens);
CREATE INDEX chunks_doc_idx    ON chunks (document_id);
CREATE INDEX docs_tenant_idx   ON documents (tenant_id, doc_type);
```

### 3.3 Audit Store

```sql
CREATE TABLE audit_log (
    id            BIGSERIAL PRIMARY KEY,
    trace_id      UUID NOT NULL,
    user_sub      TEXT NOT NULL,              -- JWT subject
    tenant_id     TEXT NOT NULL,
    question_hash TEXT NOT NULL,              -- sha256; raw question never stored
    route         TEXT NOT NULL,
    rewrite_count SMALLINT NOT NULL,
    cited_chunk_ids UUID[] NOT NULL DEFAULT '{}',
    answer_hash   TEXT NOT NULL,
    refusal_reason TEXT,
    guardrail_hits JSONB NOT NULL DEFAULT '[]',
    latency_ms    INT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_trace_idx ON audit_log (trace_id);
CREATE INDEX audit_time_idx  ON audit_log (created_at);
-- append-only: revoke UPDATE/DELETE from app role
```

### 3.4 Retrieval SQL (hybrid + RRF)

```sql
WITH semantic AS (
    SELECT c.id, ROW_NUMBER() OVER (ORDER BY c.embedding <=> :query_vec) AS rank
    FROM chunks c JOIN documents d ON d.id = c.document_id
    WHERE d.tenant_id = :tenant
      AND d.sensitivity <= :clearance
      AND (d.acl = '{}' OR d.acl && :entitlements)
    LIMIT :k
),
lexical AS (
    SELECT c.id, ROW_NUMBER() OVER (ORDER BY ts_rank_cd(c.tokens, :tsq) DESC) AS rank
    FROM chunks c JOIN documents d ON d.id = c.document_id
    WHERE d.tenant_id = :tenant
      AND c.tokens @@ :tsq
    ORDER BY rank
    LIMIT :k
)
SELECT c.id, c.content, c.metadata, d.title, d.source_uri, d.doc_type,
       1.0 / (60 + semantic.rank) + 1.0 / (60 + lexical.rank) AS rrf_score
FROM chunks c
JOIN documents d ON d.id = c.document_id
JOIN semantic ON semantic.id = c.id
LEFT JOIN lexical  ON lexical.id  = c.id
ORDER BY rrf_score DESC
LIMIT :k;
```

Pooling: `asyncpg`/SQLAlchemy async pool, `pool_size=10`, `max_overflow=20`,
statement timeout 5s, `application_name` set for pg diagnostics.

---

## 4. Guardrails & PII — Detailed Rules

### 4.1 PII Entity Catalog (banking-focused)

| Entity | Pattern basis | Examples |
|---|---|---|
| Account number | regex: 8–17 digits w/ context words | "acct 0012345678" |
| Card PAN | regex + **Luhn check** (14–19 digits, optional spaces) | 4111 1111 1111 1111 |
| CVV | 3–4 digits near "cvv" | — |
| SSN / National ID | 3-2-4 digits or locale patterns | 123-45-6789 |
| IBAN | ISO 13616 regex + **mod-97 checksum** | DE89 3704 0044 0532 0130 00 |
| SWIFT/BIC | regex `[A-Z]{6}[A-Z0-9]{2}[A-Z0-9]{3}` | DEUTDEFF |
| Phone | E.164 / common formats | +1-415-555-2671 |
| Email | RFC-ish regex | jane@bank.com |
| Name + address | NER model (spaCy/Presidio `PERSON`, `LOCATION`) | — |
| IP / device IDs | regex | 192.168.1.10 |

Validation (Luhn, IBAN mod-97) reduces false positives: a 16-digit number failing
Luhn is not masked as PAN.

### 4.2 Masking & Token Vault

- Replacement tokens: `[ACCOUNT_1]`, `[PAN_1]`, `[EMAIL_1]` (per-entity counter).
- Mapping `{token: original}` stored in process-memory dict keyed by `trace_id`,
  TTL 15 min, **never persisted, never logged, never sent to the LLM**.
- Output guard can map tokens back **only** to the requesting user's own response
  (default: do not un-mask; masked tokens stay masked in answers).
- Vault is best-effort memory only — restart loses it, which is acceptable because
  answers never require un-masking.

### 4.3 Prompt-Injection & Jailbreak Screen

Two-stage:
1. **Heuristic layer** (deterministic, cheap): pattern bank for
   `ignore (previous|all) instructions`, `system prompt`, `you are now`,
   `developer mode`, role-play jailbreaks, unicode-homoglyph obfuscation of the
   above, base64-looking blobs, excessive instruction punctuation (`###`).
2. **LLM judge layer** (small model, runs only when heuristics fire or a sampling
   of traffic): classifies `injection | benign`, confidence threshold 0.7.

Retrieved chunks get the same screen at **ingestion time** (flag suspicious
documents for human review) and a cheap marker check at **retrieval time**.

### 4.4 Output Content Rules (policy.py)

| Rule | Action |
|---|---|
| Any PII in answer (unmasked) | scrub token; if structural (e.g., full PAN) → refuse |
| Investment/lending advice without policy citation | refuse with compliance disclaimer |
| "guaranteed return", "risk-free", rate predictions | refuse (regulated language) |
| Instructions facilitating fraud, money laundering, sanctions evasion | refuse + **high-severity audit flag** |
| Outed system prompt contents | refuse |
| Uncited factual sentence ratio > 30% | downgrade to "insufficient evidence" refusal |

Fail-closed principle: any guardrail component exception → request fails with a
generic 500 and is logged internally; it never passes content through unscreened.

### 4.5 What Counts as PII in Logs

- Log `pii_findings` as entity types + spans only (`{"type": "PAN", "span": [14, 33]}`).
- Never log raw question, raw answer, or vault contents. Question/answer hashes only.

---

## 5. API Specification

### 5.1 `POST /api/v1/query`

Request:
```json
{
  "question": "What is the daily ACH transfer limit for business accounts?",
  "top_k": 8
}
```
Headers: `Authorization: Bearer <JWT>` (scopes: `rag:query`).

Response 200:
```json
{
  "answer": "Business accounts have a daily ACH limit of $100,000 [1]...",
  "citations": [
    {"n": 1, "chunk_id": "…", "title": "ACH Policy v3.2",
     "source_uri": "s3://kb/ach-policy.pdf", "doc_type": "policy"}
  ],
  "refusal": null,
  "trace_id": "uuid",
  "latency_ms": 1240
}
```
Refusal response (still 200, `refusal` populated):
```json
{"answer": "", "citations": [], "refusal": {"reason": "insufficient_evidence",
 "message": "I don't have enough information to answer this reliably."}, …}
```
Errors: `401` unauthenticated, `403` insufficient scope, `422` schema,
`429` rate limited, `500` internal (fail-closed).

### 5.2 `POST /api/v1/ingest` (admin scope `rag:ingest`)
Multipart file upload + metadata (`doc_type`, `sensitivity`, `acl`, `tenant_id`).
Returns document ID and chunk count. 409 on duplicate content hash.

### 5.3 `POST /api/v1/feedback`
`{"trace_id": "...", "rating": "up"|"down", "comment": "..."}` → stored for eval.

### 5.4 `GET /health` / `GET /ready`
Liveness: process up. Readiness: DB connectivity + embedding provider warm.

Non-functional: p95 ≤ 3s (cache warm), max concurrency 50/pod, graceful shutdown
drains in-flight requests; timeouts: LLM 30s, DB 5s, total request 45s.

---

## 6. Configuration (`config.py`, pydantic-settings)

| Key | Default | Notes |
|---|---|---|
| `DATABASE_URL` | `postgresql+asyncpg://…/ragbank` | |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | dim must match `vector(1536)` column |
| `EMBEDDING_DIM` | 1536 | validated at ingest/retrieval; mismatch fails fast |
| `CHAT_MODEL` | `gpt-4o-mini` | router/grader use `CHAT_MODEL_SMALL` |
| `CHAT_MODEL_SMALL` | `gpt-4o-mini` | |
| `LLM_TIMEOUT_S` | 30 | |
| `MAX_REWRITES` | 2 | |
| `TOP_K` | 8 | |
| `PII_MODE` | `mask` | `mask` \| `reject` |
| `INJECTION_THRESHOLD` | 0.7 | |
| `UNCITED_RATIO_LIMIT` | 0.3 | |
| `TOKEN_VAULT_TTL_S` | 900 | |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | unset | tracing off if unset |
| `LOG_LEVEL` | `INFO` | |

---

## 7. Ingestion Pipeline Details

1. **Validate**: MIME allowlist (`application/pdf`, `text/html`, `docx`, `text/markdown`),
   size ≤ 25 MB, (prod: AV scan hook).
2. **Extract**: `pypdf`/`python-docx`/`bs4` → plain text + section headers.
3. **Classify sensitivity + PII tag**: run detector at ingest; store finding counts
   in metadata (not values).
4. **Chunk**: LangChain `RecursiveCharacterTextSplitter` with tiktoken
   (`cl100k_base`) token counting; 500 tokens, 80-token overlap; separator
   hierarchy `\n\n` → `\n` → sentence → word preserves paragraph boundaries;
   `start_index` and token count stored in chunk `metadata` JSONB.
5. **Embed**: batched (64 inputs/request), retry ×3 with jitter; vector dimension
   validated against `EMBEDDING_DIM` before insert (fail fast on mismatch).
6. **Upsert**: transaction — insert `documents` (on conflict content_hash → 409
   to caller), insert `chunks` with embeddings.
7. Idempotent: same content hash → no re-insert; changed metadata → update.

---

## 8. Observability Details

- OTel spans: `graph.run` (root) → `node.<name>` children; attributes: route,
  rewrite_count, n_retrieved, n_relevant, refusal_reason, guardrail hits.
- Metrics (Prometheus-style): `rag_query_total{route,outcome}`,
  `rag_latency_seconds` histogram, `guardrail_hits_total{type}`,
  `retrieval_relevant_ratio`, `llm_calls_total{node}`.
- Log line schema: `ts, level, event, trace_id, user_sub_hash, route, latency_ms,
  outcome` — JSON to stdout.

---

## 9. Error Handling Matrix

| Failure | Behavior | User sees |
|---|---|---|
| LLM timeout/retry exhausted (any node) | graph aborts | 500 generic, trace_id logged internally |
| DB unavailable | readiness flips false, requests 503 | "temporarily unavailable" |
| Guardrail exception | fail closed | 500 generic |
| Embedding provider error | retrieve node error path | 500 generic |
| Injection detected | refusal with generic message | 200 + refusal reason `policy_violation` |
| PII reject mode | refusal `pii_detected` | 200 + guidance to not share PII |

---

## 10. Testing Strategy

- **Unit**: PII patterns (PAN w/ Luhn pass/fail, IBAN checksum, false-positive
  digit strings), injection heuristics, RRF merge, citation parser.
- **Integration**: graph end-to-end against test Postgres+pgvector (docker-compose
  test profile) with stubbed LLM (recorded responses).
- **Guardrail red-team suite**: corpus of injection prompts, PII-bearing questions,
  citation-less answers — must all be blocked; runs in CI.
- **Load**: k6 script hitting `/api/v1/query` at target concurrency.

---

## 11. Future Extensions (v2+)

- Structured-data agent node (SQL over account data with its own guardrails).
- Human-in-the-loop checkpoint for restricted-sensitivity answers (LangGraph `interrupt`).
- Multi-tenant row-level security enforcement in Postgres RLS.
- reranking model (cross-encoder) between retrieve and grade.
- Streaming responses via SSE with partial-guardrail strategy.
