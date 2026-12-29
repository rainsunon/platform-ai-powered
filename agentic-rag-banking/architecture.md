# Banking architecture

```mermaid
flowchart LR
    Browser[Next.js 16 / React 19] --> BFF[FastAPI BFF]
    BFF --> Identity[Identity / OAuth]
    BFF --> Runtime[FastAPI / LangGraph]
    Browser -->|JWT reads| Account[Account REST / SSE]
    Browser -->|JWT history and cases| Transaction[Transaction REST / SSE]
    BFF -->|exact form consent| Service[Service REST / SSE]
    Runtime --> Account
    Runtime --> Transaction
    Runtime --> Service
    Runtime --> Models[GPT-4o / GPT-4o-mini]
    Runtime --> Embeddings[text-embedding-3-small]
    Runtime --> Redis[Redis semantic cache]
    Runtime --> DB[PostgreSQL / pgvector / HNSW / checkpoints]
    Account --> DB
    Transaction --> DB
    Service --> DB
    Runtime --> Telemetry[LangFuse / Sentry]
    Runtime --> Approval[Encrypted outreach approval queue]
    Approval -->|independent human approval| Providers[SendGrid / Meta Cloud API]
```

The coordinator conditionally routes to Account, Transaction, Service, document research or low-complexity text generation. Specialists discover only their fixed tool routes. LangGraph bounds research retries and tool loops, persists owner-partitioned checkpoints, and interrupts banking writes for exact browser approval. PostgreSQL claims dispatches before external execution; uncertainty does not permit automatic replay.

Identity verifies active principals and current identity versions. Account and Transaction services verify ownership at the service layer, and operator actions retain their assignment/version checks. Service MCP discovers available protected forms; business-action consent and bank dispatch remain in the Service API. The BFF holds chat/OAuth continuation custody and contains no database access.

Document retrieval joins customer rows with cosine-ranked pgvector results. HNSW is created concurrently through an explicit Alembic migration. Redis caches only pure routing/draft work inside owner/context partitions; fresh banking reads and mutations bypass it. New runtime I/O is asynchronous; existing synchronous business repositories run in managed worker threads.

The Next.js server renders the document/layout and static assets. Interactive banking, OAuth, administration, review and chat remain in the client workspace under `src/views`; their existing browser contracts are preserved. React Query scopes queue data to the active identity and polls outreach status.

Outreach payloads are encrypted and immutable after submission. Only a different active staff member can approve the displayed message. Dispatch commits before the provider call and records a receipt, rejection or uncertainty. No model or background scheduler sends messages.

The [migration guide](docs/stack-migration.md) is the active source map and operations guide. Earlier Foundry/Agent Framework ADRs and implementation-specific documents describe the retired runtime; banking data/authorization decisions continue to apply. No source diagram is evidence of deployed acceptance.
