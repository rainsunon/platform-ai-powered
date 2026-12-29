# Banking Assistant — Architecture v2 design

The current design follows [new-architecture-v2.png](new-architecture-v2.png).
It combines one coordinator, three banking specialists and three explicit AI
execution gateways within the existing Microsoft Agent Framework Responses host.
[The detailed UML design](new-design.md) covers domain models, service actions,
consent state machines, deployment and evaluation. [Gateway operations](docs/gateways-v2.md)
is the configuration reference; [ADR 0013](docs/adr/0013-agent-mcp-llm-gateways.md)
records the updated specialist/gateway boundary. [Runtime UML](docs/runtime-uml.md)
adds class, guarded-call, memory-state and inference-accounting views for the
features accepted in [ADR 0014](docs/adr/0014-private-observability-and-session-memory.md).

## Execution flow

```mermaid
flowchart TB
    UI[Chat UI] --> BFF[Responses BFF]
    BFF --> Entry[Redacted input and verified identity]
    subgraph Runtime[Responses Agent runtime]
        Coordinator[Coordinator] --> AG[Agent Gateway]
        AG --> Specialists[Account, Transaction and Service specialists]
        Shared[Shared request/tool guards and PII middleware]
        Memory[Bounded owner/session-scoped memory]
        MCP[MCP Gateway]
        LLM[LLM Gateway and admission]
        Observe[Private execution and usage observations]
        Coordinator -. shared runtime controls .-> Shared
        Specialists -. shared runtime controls .-> Shared
        Shared -. note lifecycle .-> Memory
        Coordinator --> LLM
        Specialists --> LLM
        Specialists --> MCP
        LLM -. once per inference .-> Observe
        Shared -. controlled event counts .-> Observe
    end
    Entry --> Coordinator
    MCP --> APIs[Authorized banking MCP services]
    LLM --> Models[Configured model client]
    Memory -. provider JSON state .-> Checkpoints[Native checkpoints]
    LLM -. optional pre-call fixed amount .-> Allowance[(Single-host allowance metadata)]
    Observe -. optional post-call estimate .-> Costs[(Single-host usage metadata)]
    Observe -. OTel spans and counters .-> Monitor[Configured monitoring destination]
    Resources[Python process and visible-host gauges] -. OTel metrics .-> Monitor
    Workbook[Operator workbook] -->|query| Monitor
```

Agent Gateway validates the registered coordinator and three specialists, then
builds coordinator-only handoff edges using the checkpoint-aware handoff builder.
The participant names remain stable so native Responses checkpoints can continue
the same workflow. Each Responses request constructs fresh workflow resources;
clients can be reused by provider/model within that request.

MCP Gateway resolves fixed routes: AccountAgent can access Account tools;
TransactionHistoryAgent can access Account context and Transaction tools;
ServiceAgent can access Service discovery. Triage has only handoff tools.
Connections retain the existing exact tool allowlists and selected OAuth/HMAC
transport. Framework-managed HTTP connections get dynamic customer headers;
explicit synthetic replay sessions do not get unsupported header providers.
Native hosted Toolbox consent retains its separate runtime acceptance gate.

LLM Gateway resolves provider/model routes, creates configured clients, enforces
per-inference output limits and serialized input-size limits, and optionally charges
a durable monthly allocation before dispatch. Admission runs on initial inference,
resumed turns and tool-result followups. It does not truncate history, expose
credentials, change locale or infer business authorization.

## Scope and service ownership

| Component | Responsibility |
| --- | --- |
| React | Authenticated customer/operator/admin workspaces, banking views, chat and protected Service forms |
| Responses BFF | Current-Identity validation, allowlisted identity/admin facades, Responses transport, OAuth grant custody and fixed Service-action forwarding |
| Identity | Argon2 credentials, fixed roles, lifecycle, identity versions, application JWTs and separate MCP OAuth issuance |
| Account REST/MCP | Owned account/card reads, opaque card discovery and runtime balance/status projections |
| Transaction REST/MCP | Scoped history, recognition, explicit dispute intake, case readback, assigned operator verdicts and recorded effects |
| Service REST/MCP | Read-only MCP operation discovery; encrypted protected-form previews and exact-consent bank-action dispatch |
| Shared and Data | Canonical SQLModel persistence, ownership/authentication helpers, Alembic migrations and scoped ingestion |

The browser still calls Account and Transaction REST directly with application
JWTs. Chat, identity/admin operations, OAuth coordination and protected Service
actions use the BFF. The AI gateways add no public HTTP entrypoint. Customer
ownership and operator assignment are deterministic service rules, independent
of model routing and prompts.

The screenshot's transfer-money box remains unavailable: the gateway update does
not create a payment tool. Statements, address changes, cheque books and KYC use
protected forms. Chat, MCP access consent and generic tool approval do not approve
bank mutations. The existing `BankGateway` adapter is distinct from Agent/MCP/LLM
Gateway; only a validated bank receipt can establish submission/completion.

## Policy and limits

The Agent loads optional `GATEWAY_POLICY_PATH` YAML at host creation. The hosted
manifest selects the bundled [gateway-policy.yaml](app/agent/gateway-policy.yaml).
Unknown participants/fields, duplicate keys, unsafe YAML, oversized/unreadable files
and invalid limits fail closed. Omitted policy entries use built-in limits.

| Policy | Behavior |
| --- | --- |
| `provider`, `model` | Per-agent overrides of existing environment routing; credentials/endpoints remain server-side environment settings |
| `max_tokens_per_request` | Maximum output tokens per inference; default 8,000, including followups |
| `max_input_bytes` | Serialized messages, instructions and function schemas; default 256,000 UTF-8 bytes |
| `monthly_budget`, `reservation_usd` | Optional fixed USD allocation charged before each inference; both must be configured |
| `GATEWAY_BUDGET_DB_PATH` | Required persistent local ledger path when monetary allocation is enabled |
| `pricing` | Optional versioned input/output and cache USD rates; absent or incomplete prices remain unknown costs |
| `AI_COST_DB_PATH` | Optional post-inference monthly usage/cost aggregate file, separate from allowance admission |
| `AGENT_MEMORY_*` | Enable bounded provider notes and configure entry/text bounds and idle TTL |
| `BANKING_RESOURCE_METRICS_ENABLED`, `OBSERVABILITY_DISK_PATH` | Configure content-free process/visible-host probes |

Monthly allocation uses UTC calendar months and integer microdollars. Atomic
increments protect concurrent workers sharing the same ledger file. Errors and
cancellations retain allocations because a provider may already have accepted a
request. The ledger stores no model/customer content and survives process restart.
It is single-host operational metadata, separate from PostgreSQL banking state,
and represents configured reservations rather than actual provider billing.
Horizontal deployments need a shared transactional budget service/provider-side
cost controls; separate replica files do not provide a global monthly cap.
The supplied policy leaves monetary allocation disabled.

Foundry and OpenAI-compatible external/self-hosted inference remain supported.
Claude/Gemini model labels require a configured compatible endpoint or Foundry
model deployment, plus runtime compatibility checks. No native vendor API adapter
or automatic cross-provider fallback is inferred from the screenshot.

## Privacy, state and approval

Authenticated locale applies to all model-generated prose. PII filtering runs on
browser/BFF prose, copied model context and buffered model output. Structured
capabilities and canonical status codes retain their transport meaning. Never put
addresses, KYC documents, credentials or MCP grants into chat or model policy files.

Native Responses checkpoints, temporary browser threads, immutable dispute snapshots
and protected Service-action records have separate lifetimes and purposes. A missing
response never proves a failed mutation. Existing-case recovery reads recorded
outcomes and does not replay uncertain writes. Gateway admission failures do not
change these recovery rules.

## Runtime safety, memory and operator observations

All four participants use direct-extraction and fixed-tool execution guardrails;
existing model-context and buffered output redaction remain active. PII observations
are counts of transformations, never captured customer text. Native MCP consent
retains its outermost middleware order.

Each Agent keeps bounded redacted notes in its native session/checkpoint state,
bound to verified owner and session with idle expiry. Recall is added only for a
fresh-turn input, preserving the native workflow's complete-history path. Memory
never authorizes actions or substitutes for current bank facts.

Correlated agent/model/tool spans carry static prompt fingerprints, sizes, outcomes
and latency without request/response bodies. Provider token counts plus explicitly
configured model prices generate cost estimates, separately from monthly allowance
admission; missing prices/usage stay unknown. Optional local monthly aggregates
retain no customer content. Shared OTel resource collectors cover CPU, RSS/virtual
memory, host memory, filesystem utilization, threads, descriptors and uptime.

The [feature guide](docs/observability-memory-safety.md), [operator workbook](infra/observability/banking-workbook.json)
and [workspace queries](infra/observability/queries.kql) define configuration and
interpretation. Hosted memory isolation, exporter ingestion and invoice accuracy
still require runtime acceptance.

## Deployment and validation

All three gateways ship inside the Agent artifact. Local development continues
with seven processes: Identity, Account, Transaction, Service, Agent, BFF and Vite.
Terraform retains the six App Services; the hosted Agent has its separate azd root.
No additional gateway ports, cloud resources or banking schema migration is needed.
The optional allocation metadata ledger initializes only when explicitly configured.

The Agent suite includes gateway policy, denied-route, SDK inference-limit and
concurrent/restart/monthly-allocation regressions. Existing native consent,
continuation, ownership and MCP replay tests remain required. Dependency manifests,
Agent/evaluation lock metadata and the frozen hosted requirements export are aligned.
[Verification](docs/verification.md) records checks actually run and remaining runtime
limits. Offline success does not establish hosted customer isolation, provider
quality, live financial data or bank-side acceptance.
