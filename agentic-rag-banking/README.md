# agentic-rag-banking

Agentic RAG platform for banking: **LangGraph** agent orchestration, **pgvector**
hybrid retrieval, **LangChain** tooling, and **FastAPI** serving — with layered
PII and policy guardrails at the input, retrieval, and output boundaries.

## Documentation
- [architecture.md](./architecture.md) — system architecture
- [detailed_design.md](./detailed_design.md) — detailed design (state, DDL, guardrail rules, API spec)

## Quick start

```bash
cd agentic-rag-banking
cp .env.example .env        # set OPENAI_API_KEY, DATABASE_URL
docker compose up --build   # postgres+pgvector and API on :8000
```

API docs: http://localhost:8000/docs

## Local development

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

## Tests

```bash
pytest tests/ -v
```

## The agentic flow

```
input_guard → router → retrieve → grade ⇄ rewrite → synthesize → output_guard → finalize
```

- **input_guard** — PII detection/masking (PAN/Luhn, IBAN/mod-97, SSN, account#),
  prompt-injection heuristics, banking topic allowlist
- **router** — intent classification (knowledge RAG / structured / refusal)
- **retrieve** — pgvector HNSW semantic + tsvector lexical, RRF fusion, ACL-filtered
- **grade** — strict relevance grading; all-irrelevant triggers bounded rewrite loop
- **synthesize** — grounded generation with inline citations, untrusted-data framing
- **output_guard** — PII scrub, banned-language rules, citation verification
- **finalize** — response assembly + append-only audit record

Guardrails fail **closed**: any guardrail error blocks the response rather than
passing content through unscreened.
