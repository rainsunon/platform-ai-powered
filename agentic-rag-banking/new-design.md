# Banking Assistant: Architecture v2 and UML Design

Source review: 2026-12-27. This document describes the supplied checkout, including Service and the Agent, MCP and LLM gateways from [the v2 diagram](new-architecture-v2.png). It includes execution guardrails, PII redaction, bounded Agent memory, usage-based cost estimates and private runtime/resource observations. It is an implementation analysis, with proposed improvements explicitly identified. It does not establish live deployment, bank integration, model quality, PostgreSQL concurrency, or customer-data acceptance.

The architecture is a **service-oriented banking application with a selective Backend for Frontend (BFF), a checkpointed multi-agent handoff workflow, and persisted human-approval state machines**. Its data access is structured PostgreSQL retrieval through authorized REST/MCP services. No active vector index, embedding pipeline, or document-retrieval stage appears in the inspected runtime; describing the system simply as “RAG” hides its actual design.

The diagrams use Mermaid. Component and deployment views use flowcharts; class, sequence, and state views use UML-oriented Mermaid syntax. Arrows in component views indicate dependencies or calls, not an asynchronous event bus.

## 1. Scope and evidence

The review covered runtime entrypoints, agent construction and adapters, browser routes and clients, Identity, Account, Transaction, Service, shared persistence/security helpers, Alembic migrations, ingestion, evaluations, Terraform, azd manifests, local orchestration, and CI/CD definitions. Existing tests and verification records were inspected as supporting evidence. Gateway and Agent offline verification is recorded in [verification](docs/verification.md). Cloud operations, banking database mutations and billable model calls were not executed for the gateway update.

[Service implementation design](docs/modified-design.md) defines the protected action
contract. [Gateway operations](docs/gateways-v2.md) defines routing and model admission.
[ARCHITECTURE.md](ARCHITECTURE.md), [AGENTS.md](AGENTS.md) and
[ADR 0013](docs/adr/0013-agent-mcp-llm-gateways.md) define the gateway scope;
[ADR 0014](docs/adr/0014-private-observability-and-session-memory.md) defines safety,
memory and observations. [Runtime UML](docs/runtime-uml.md) expands those mechanisms.

### Main source map

| Area | Implementation anchors | Responsibility |
| --- | --- | --- |
| Browser | [App.tsx](app/frontend/banking-web/src/App.tsx), [AuthContext](app/frontend/banking-web/src/context/AuthContext.tsx), [API clients](app/frontend/banking-web/src/api) | Customer, operator, and administrator workspaces; authentication state; direct financial reads; chat and private forms |
| Responses BFF | [main.py](app/responses-bff/src/bff/main.py), [routers](app/responses-bff/src/bff/routers), [identity helpers](app/responses-bff/src/bff/identity) | Database-free authentication/admin facades, customer chat, signed continuation, OAuth grant custody, bank-action forwarding |
| Agent host | [main.py](app/agent/main.py), [workflow](app/agent/src/app/agents/azure_chat/hosted_workflow.py), [runtime tools](app/agent/src/app/adapters/runtime_tools.py) | Per-request workflow/clients; Agent Gateway dispatch, MCP Gateway routing and LLM Gateway admission |
| Safety and PII | [execution gates](app/agent/src/app/guardrails/execution.py), [model privacy](app/agent/src/app/guardrails/model_input.py), [output masking](app/agent/src/app/guardrails/pii_output_middleware.py) | Direct extraction refusals, fixed tool routes, bounded arguments and private text handling |
| Agent memory | [SessionMemoryProvider](app/agent/src/app/context/session_memory.py) | Redacted bounded notes in native owner/session-scoped state; no duplicate full-history replay |
| Usage and costs | [model observations](app/agent/src/app/observability/model.py), [cost estimates and ledger](app/agent/src/app/observability/costs.py) | Finalize each inference once, classify unknown usage/pricing and optionally persist content-free monthly aggregates |
| Runtime and resources | [Observer](app/agent/src/app/observability/runtime.py), [ResourceMetrics](app/business-api/shared/src/banking_shared/resource_metrics.py), [operator workbook](infra/observability/banking-workbook.json) | Static prompt versions, correlated calls, safety counts and process/visible-host gauges |
| Identity | [HTTP boundary](app/business-api/identity/src/identity/main.py), [IdentityService](app/business-api/identity/src/identity/services/service.py), [OAuth routes](app/business-api/identity/src/identity/oauth_routes.py) | Credentials, profiles, fixed roles, lifecycle, JWT issuance/introspection, OAuth authorization server |
| Account | [entrypoint](app/business-api/account/src/banking_account/main.py), [services](app/business-api/account/src/banking_account/services/products.py) | Owned account/card reads, runtime balance/status projections, opaque card discovery |
| Transaction | [entrypoint](app/business-api/transaction/src/banking_transaction/main.py), [services](app/business-api/transaction/src/banking_transaction/services) | History, recognition, consented dispute intake, operator assignment/verdicts, recorded financial effects |
| Service | [actions](app/business-api/service/src/banking_service/actions.py), [ActionStore](app/business-api/service/src/banking_service/action_store.py), [BankGateway](app/business-api/service/src/banking_service/bank_gateway.py) | Read-only service discovery and a separate encrypted, consented bank-action ledger |
| Shared | [banking_shared](app/business-api/shared/src/banking_shared) | Canonical tables, ownership, JWT/MCP validation, privacy filtering, database/session utilities, tracing |
| Data | [ingestion orchestrator](app/business-api/data/src/banking_data/ingestion/run_pipeline.py), [migrations](app/business-api/data/alembic/versions) | CSV profiling/scoping/loading/verification, schema evolution, explicit identity seeding, estimated monthly snapshots |
| Evaluations | [guide](evals/README.md), [banking_evals](evals/src/banking_evals) | Offline replay/scoring, held-out and semantic evaluation infrastructure, opt-in model runs, design-safety checks |
| Operations | [Terraform](infra/main.tf), [root azd](azure.yaml), [agent azd](app/agent/azure.yaml), [workflows](.github/workflows), [tasks](.vscode/tasks.json) | Cloud topology, source packaging, local startup, independent CI/CD and manual database operations |

## 2. Architectural shape

### 2.1 System and component diagram

```mermaid
flowchart TB
    Customer[Customer] --> Web
    Operator[Operator] --> Web
    Admin[Administrator] --> Web
    Web[React banking UI] -->|auth, chat, OAuth and private forms| BFF[Responses BFF]
    BFF -->|current identity and facades| Identity[Identity REST and OAuth]
    Web -->|JWT account and card reads| Account[Account REST and MCP]
    Web -->|JWT history and case reads| Transaction[Transaction REST and MCP]
    BFF -->|exact-consent action facade| Service[Service REST and MCP]

    subgraph AI[Single Responses Agent host]
        Host[Request-scoped workflow factory]
        subgraph Participants[Four framework Agent participants]
            Coordinator[Coordinator]
            Accounts[AccountAgent]
            Transactions[TransactionHistoryAgent]
            Services[ServiceAgent]
        end
        AG[Agent Gateway]
        MG[MCP Gateway]
        LG[LLM Gateway and admission]
        Guard[Request and tool execution guards]
        PII[Copied input and buffered output redaction]
        Memory[Per-agent bounded session memory]
        Obs[Private agent, model and tool observations]
        Host --> Coordinator
        Coordinator --> AG
        AG --> Accounts
        AG --> Transactions
        AG --> Services
        Accounts --> MG
        Transactions --> MG
        Services --> MG
        Participants -->|inference| LG
        Participants -. shared policies .-> Guard
        Participants -. privacy .-> PII
        Participants -. native session context .-> Memory
        Participants -. execution metadata .-> Obs
        LG -. usage and pricing coverage .-> Obs
    end
    BFF -->|verified identity and redacted Responses input| Host
    MG -->|Account tool allowlist| Account
    MG -->|Transaction tool allowlist| Transaction
    MG -->|discovery only| Service
    LG --> Models[Configured Foundry or compatible model client]
    LG -. optional pre-call reservation .-> Allocation[(Local allowance metadata)]
    Obs -. optional post-call aggregate .-> Cost[(Local usage and cost metadata)]
    Host --> Checkpoints[Native workflow checkpoints]
    Memory -. JSON state within same checkpoints .-> Checkpoints
    Obs -. content-free spans and metrics .-> OTel[Existing OTel export pipeline]
    Resources[Shared Python process and host probes] -. gauges .-> OTel
    OTel -. configured destination .-> Monitor[Application Insights and Log Analytics]
    Workbook[Operator workbook and KQL] -->|query ingested metadata| Monitor

    Identity --> DB[(PostgreSQL banking and support state)]
    Account --> DB
    Transaction --> DB
    Service --> DB
    Service -->|approved exact operation| Bank[Configured bank adapter]
    Data[Data pipeline and Alembic] --> DB
```

**Selective BFF:** the browser calls Account and Transaction REST directly, while chat, Identity/admin facades, OAuth coordination, and private bank actions pass through the BFF. The BFF is neither a universal API gateway nor an owner of banking tables. No browser call should connect directly to the agent/model endpoint.

**Logical domain boundaries over shared storage:** services own business behavior but share a database and canonical model package. This gives simple joins and atomic support-case transactions, with schema/release coupling. The checkout is not a set of independently owned databases or a strict microservice isolation model.

**Two different mutation models:** Transaction records dispute decisions and local financial adjustments in PostgreSQL. Service sends explicitly approved operations to a configurable external bank adapter. Their consent, idempotency, recovery, and success meanings differ.

### 2.2 Runtime and framework inventory

| Layer | Technology and execution model |
| --- | --- |
| UI | React 18, TypeScript, Vite, React Router, TanStack Query, Tailwind/Radix components, i18next |
| HTTP/MCP services | FastAPI/Uvicorn; Account, Transaction, and Service mount FastMCP at `/mcp` and expose REST routes |
| Agent | Microsoft Agent Framework, `ResponsesWorkflowHostServer`, checkpoint-aware `HandoffBuilder` adapter; hosting uses the agent-server runtime rather than a FastAPI application |
| Models | LLM Gateway selects `WorkflowFoundryChatClient` or `WorkflowOpenAIChatClient`, enforces input/output limits and optional monthly allocation; the latter adapter uses Chat Completions with retries disabled |
| Banking persistence | SQLModel/SQLAlchemy and PostgreSQL; most business services use synchronous sessions, while Service's action ledger uses asynchronous SQLAlchemy sessions |
| Agent memory | JSON-native provider state in existing sessions/checkpoints; bounded redacted notes with owner/session binding and idle TTL |
| Operational metadata | Optional local SQLite allowance and cost-usage tables; separate pre-call reservations and post-call estimates, with single-host limits |
| Observations | Existing OTel exporters; metadata-only execution spans and resource gauges; importable Azure Monitor workbook and KQL |
| Migrations | Alembic, including `20261227_0014` for `support.bank_actions` and `support.bank_action_events` |
| Delivery | Per-component Python projects and lockfiles, frontend npm project, Terraform, separate App Service and Foundry azd roots |

The browser-to-agent protocol remains Responses even when model inference uses Chat Completions. `AGENT_RUNTIME` chooses execution/tool transport; model-provider settings independently choose inference routing.

## 3. Agent workflow and tool boundaries

### 3.1 UML class/dependency view

```mermaid
classDiagram
    class ResponsesWorkflowHostServer
    class AgentGateway
    class CheckpointedHandoffBuilder
    class Agent
    class AgentSession {
        +session_id
        +state
        +to_dict()
        +from_dict(data)
    }
    class MCPGateway
    class MCPStreamableHTTPTool
    class LLMGateway
    class LLMAdmissionMiddleware
    class ModelObservationMiddleware
    class BudgetLedger
    class CostLedger
    class SessionMemoryProvider
    class RequestGuardrailMiddleware
    class FunctionSafetyMiddleware
    class ModelInputPrivacyMiddleware
    class PIIOutputGuardrailMiddleware
    class AgentObservationMiddleware
    class ToolObservationMiddleware
    class Observer

    ResponsesWorkflowHostServer ..> AgentGateway : workflow factory
    AgentGateway ..> CheckpointedHandoffBuilder : validated handoff edges
    CheckpointedHandoffBuilder ..> Agent : coordinator and three specialists
    ResponsesWorkflowHostServer ..> MCPGateway : resolve scoped tools in factory
    MCPGateway ..> MCPStreamableHTTPTool : authenticated allowlists
    Agent o-- MCPStreamableHTTPTool : selected tools
    ResponsesWorkflowHostServer ..> LLMGateway : configured model clients
    LLMGateway ..> LLMAdmissionMiddleware : per-participant admission
    LLMAdmissionMiddleware ..> BudgetLedger : optional pre-call reservation
    LLMAdmissionMiddleware --> ModelObservationMiddleware : admitted inference
    ModelObservationMiddleware ..> CostLedger : optional usage estimate
    Agent o-- SessionMemoryProvider : owns provider
    Agent ..> AgentSession : native session
    SessionMemoryProvider ..> AgentSession : bounded JSON notes
    Agent o-- RequestGuardrailMiddleware
    Agent o-- FunctionSafetyMiddleware
    Agent o-- ModelInputPrivacyMiddleware
    Agent o-- PIIOutputGuardrailMiddleware
    Agent o-- AgentObservationMiddleware
    Agent o-- ToolObservationMiddleware
    AgentObservationMiddleware --> Observer
    ToolObservationMiddleware --> Observer
    ModelObservationMiddleware --> Observer
```

The diagram shows framework `Agent` participants rather than treating the specialist
construction wrappers as subclasses or separate services. All four participants
receive the shared runtime policies. Native MCP consent remains the outermost
specialist agent middleware; agent/chat/function middleware have distinct pipelines.
[The expanded runtime class model](docs/runtime-uml.md#1-runtime-class-model)
shows those inheritance and ownership relationships.

### 3.2 Handoff behavior

`create_server()` configures the host and creates a fresh workflow for each Responses request. Clients are reused only within that request when provider/model routes match. This avoids sharing request-owned SDK resources across requests. Native checkpoints provide cross-turn state; `NoHistoryProvider` avoids a competing history mechanism for triage.

The workflow starts at triage. Agent Gateway validates the coordinator and exact specialist set, then registers outgoing handoffs to Account, Transaction, and Service. MCP Gateway resolves the authorized tool connections before participant construction. It terminates on final assistant text without a pending function call, or on an OAuth consent challenge that must be resumed in a new request. The custom checkpointed start executor broadcasts fresh user input into a restored conversation, compensating for an SDK behavior; it deliberately rejects autonomous mode.

| Participant | Tools and scope |
| --- | --- |
| Triage | Handoff selection; no banking tool access attached directly |
| AccountAgent | Six allowlisted Account tools: account discovery/details/beneficiaries, cards, suffix discovery, card details |
| TransactionHistoryAgent | Account context plus twelve allowlisted Transaction tools: transaction reads, bounded recognition, dispute preview/report/recovery/legacy approval, case reads/timeline, statement discovery |
| ServiceAgent | Five allowlisted discovery tools: list operations, statement, address, cheque book, KYC; no bank-action dispatch tool |

Statement inquiries prefer Transaction. Service retains statement-discovery compatibility. If local `SERVICE_MCP_URL` is absent, ServiceAgent still exists but has no Service tool and must explain unavailability. Hosted Service Toolbox is code-configurable and enabled in the agent manifest.

LLM Gateway supports a smaller triage model, per-specialist deployments, provider selection, configured timeouts, bounded function-invocation iterations and strict YAML policy. Every participant uses per-inference admission, including tool followups. Policy controls maximum output tokens and serialized input bytes, plus optional persistent single-host monthly allocations. See [gateway operations](docs/gateways-v2.md) for the distinction between configured reservations and actual billing. A self-hosted endpoint changes where inference runs; it does not automatically change checkpoint storage, telemetry destinations, authorization, or retention.

### 3.3 Chat sequence and continuation

```mermaid
sequenceDiagram
    actor C as Customer
    participant B as Responses BFF
    participant I as Identity
    participant H as Responses host
    participant K as Native checkpoints
    participant A as Coordinator and Agent Gateway
    participant S as Selected specialist and shared runtime policies
    participant M as SessionMemoryProvider
    participant L as LLM Gateway
    participant T as MCP tool boundary
    participant O as Private observations

    C->>B: Chat input, application JWT and optional opaque continuation
    B->>I: Verify current active identity without caching
    I-->>B: Verified role, customer, locale and identity revision
    B->>B: Minimize input and validate continuation ownership
    B->>H: Redacted input and signed banking identity
    opt Continue an existing native conversation
        H->>K: Restore workflow and session state
        K-->>H: Native history and provider state
    end
    H->>A: Run coordinator with shared safety and locale policies
    A->>L: Admit coordinator inference
    L-->>A: Registered handoff selection
    A->>S: Execute selected specialist through native consent boundary
    alt Native OAuth consent required
        S-->>B: Structured challenge without a banking mutation
        S-->>O: Consent-required count without URL or grant
    else Specialist ready
        S->>S: Apply direct-extraction guard
        S->>M: Validate owner, session and idle TTL
        M-->>S: Bounded recall only if native history is not duplicated
        loop Inference and authorized tool followups
            S->>S: Filter copied model-bound text and tool prose
            S->>L: Enforce limits and optional pre-call allowance
            L-->>S: Model result with usage observations
            opt Approved MCP function requested
                S->>T: Check route, argument size and native approval controls
                T->>T: Authenticate and enforce service ownership and exact consent
                T-->>S: Authorized result or controlled failure
            end
        end
        S->>M: Store independently redacted bounded notes
        S->>S: Localize and mask buffered assistant text
        S-->>O: Prompt version, outcomes, durations and known usage
        S-->>H: Guarded response and structured protocol events
        H->>K: Save native workflow and provider state
        H-->>B: Responses events
    end
    alt Turn completed with usable continuation
        B-->>C: Response and signed continuation
    else Failed, cancelled or uncertain turn
        B-->>C: Recovery state without automatic mutation replay
    end
```

The BFF rejects caller-supplied `previous_response_id` and `agent_session_id`. The browser supplies an opaque BFF continuation value; the BFF validates it before deriving the upstream response reference. Binding includes the user/customer revision and configured upstream context. In local mode it derives the host session partition from the verified owner scope.

Three continuity stores have different meanings; bounded Agent notes are part of the native store:

| Store | Contents | Limits |
| --- | --- | --- |
| Tab `sessionStorage` | Temporary visible threads, receipts, recovery metadata | Same-login reload recovery; cleared on logout/new login; browser state is not authoritative |
| Native host checkpoints | Workflow/history plus per-agent redacted JSON memory notes in `AgentSession.state` | Notes default to 8 entries / 4,096 total text characters / 3,600-second idle TTL; checkpoint access, encryption, retention and hosted isolation remain separate deployment controls |
| PostgreSQL case snapshot | Immutable, bounded customer-provided intake messages | Up to 100 messages/100,000 characters; no post-intake archive and no provider-execution resume |

[The guarded invocation UML](docs/runtime-uml.md#2-guarded-agent-and-tool-sequence)
expands the runtime hooks; [the memory state machine](docs/runtime-uml.md#3-session-memory-lifecycle)
shows isolation, expiry and recall. The coordinator can also refuse a direct extraction
request before handoff. A consent challenge is an incomplete resumable protocol turn,
not successful banking work. Cost/allowance files are operational aggregates and do
not store or resume conversations.

Dispute recovery reads an existing owned case/proposal. It is not permission to repeat intake when a result is missing or inconclusive. Confirmed-case acknowledgement can start a fresh thread referring to the existing case.

## 4. Authentication, authorization, and privacy

### 4.1 Trust contracts

| Hop | Contract | Enforcement and limitation |
| --- | --- | --- |
| Browser → BFF/REST | Application HS256 JWT | Signature/issuer/audience/expiry, fixed role, current Identity version and profile; protected boundaries fail closed on Identity outage |
| BFF → Identity introspection | Separate internal service secret | `AUTH_INTERNAL_SECRET`; distinct from the agent signer |
| BFF → agent | Signed banking identity plus platform partitioning where applicable | Agent identity derives from verified claims, not chat text; hosted forwarding still needs end-to-end evidence |
| Agent → direct MCP, HMAC mode | Fresh short-lived internal bearer | Authenticated customer ID; ownership remains a business-service check |
| Agent → direct MCP, OAuth mode | Customer OAuth access grant | Exact `mcp.access`, trusted issuer/audience/JWKS, bounded lifetime; invalid OAuth does not fall back to HMAC |
| Hosted agent → Toolbox → MCP | Foundry connection and platform consent | Banking-user/grant binding and two-user isolation remain separate acceptance gates |
| Service → bank adapter | Server-only API credential and action UUID idempotency key | Adapter independently enforces authority, step-up, durable deduplication, and operation semantics |

Staff identities have no fabricated customer association. UI route guards improve navigation, while service checks enforce authority. Operator role alone does not authorize a verdict: the operator must own the claim and submit expected case/evidence versions.

Customer ownership is resolved through persisted product/customer relationships. Most public banking lookups use `product_number`; the product-history REST route also supports an internal product identifier and performs ownership checks. The opaque `cardref_` alias is a model-safe lookup handle, not a bearer credential. Missing and foreign owned resources should present equivalent denial behavior.

### 4.2 Local OAuth sequence

```mermaid
sequenceDiagram
    actor C as Customer
    participant UI as Browser consent UI
    participant B as BFF OAuth client
    participant I as Identity OAuth server
    participant DB as PostgreSQL oauth schema
    participant A as Local agent
    participant M as Banking MCP

    UI->>B: Start grant with application JWT
    B->>B: Bind state and PKCE verifier to current session
    B-->>UI: Validated consent request
    C->>UI: Explicit Allow or Deny
    UI->>B: Authorize through BFF facade
    B->>I: Validated customer authorization request
    I->>DB: Persist single-use expiring authorization code
    I-->>UI: Code returned through consent flow
    UI->>B: Callback with state and code
    B->>I: Exchange code with client authentication and PKCE
    I->>DB: Consume code and record grant
    I-->>B: Short-lived customer access token
    B->>B: Hold grant in process memory
    B->>A: Subsequent chat with server-owned grant
    A->>M: OAuth bearer with mcp.access
    M->>M: Validate JWT locally and enforce ownership
```

The BFF's pending OAuth state and grants are process-local dictionaries with expiry and capacity bounds. Restart loses them; multiple replicas require an explicit custody/routing design. MCP OAuth validation is local JWT validation, not the uncached application-JWT introspection path, so profile/revocation freshness is bounded by token lifetime. OAuth access consent does not approve a dispute or a bank action.

### 4.3 Privacy data flow

```mermaid
flowchart LR
    Chat[Chat prose] --> Entry[Browser and BFF minimization]
    Entry --> Parse[Agent input redaction]
    Parse --> Native[Native workflow context]
    Native --> Input[Copy and filter model-bound messages]
    Tools[Authorized tool results] --> Input
    Input --> Model[Configured model]
    Model --> Output[Buffer and mask assistant prose]
    Output --> Reply[Localized response]
    Native --> Memory[Redact and bound independent memory copy]
    Memory --> State[Native AgentSession provider state]
    Native -. prompt version and sizes only .-> Observe[Private OTel observations]
    Input -. transformation counts only .-> Observe
    Output -. transformation counts only .-> Observe
    Model -. known usage counts only .-> Observe
    Forms[Private Service form parameters] --> API[Protected BFF and Service action API]
    API --> Ledger[Encrypted PostgreSQL action records]
```

Private Service form parameters do not enter chat, model prompts or memory.
Custom telemetry receives neither prompt/tool bodies nor memory text. Authorized
tool results enter model context through input filtering; structured capabilities
retain their protocol meaning and are never copied into operational cost rows.
Redaction is heuristic, so these enforcement points do not prove removal of every
personal entity.

Browser chat minimization, BFF payload filtering, agent input parsing, model-input copies, and output masking form multiple layers. Pattern/checksum filtering targets recognized PANs, contact/identity patterns, private structured fields, credentials, and connection URLs. It is bounded filtering, not universal personal-entity recognition.

Assistant text is buffered per message before release, with a 100,000-character limit, so an unsafe partial prefix is not streamed before classification. This improves masking at the cost of time to first visible answer. Structured protocol capabilities and trusted tool state are handled differently from free text and can remain in native workflow state.

Service-form private fields stay in volatile React state, travel only through the protected BFF/Service API, and are encrypted in the ledger. Public action projections exclude the encrypted payload and exact parameters. Validation responses omit submitted values; action responses use `Cache-Control: no-store`.

UI labels and human-readable agent responses follow authenticated `en`/`es`/`pt` locale. Tool definitions and instructions remain English; canonical structured status codes remain unchanged. Locale middleware/tests establish a mechanism, not measured live multilingual quality.

## 5. Persistence and UML domain models

### 5.1 Identity and banking entities

```mermaid
classDiagram
    class User {
        +str id
        +str email
        +str password_hash
        +str status
        +int identity_version
        +str locale
    }
    class Role {
        +int id
        +str name
    }
    class UserRole {
        +str user_id
        +int role_id
    }
    class CustomerUser {
        +str user_id
        +str customer_id
    }
    class Operator {
        +str user_id
    }
    class Customer {
        +str customer_id
        +str customer_status
    }
    class Branch {
        +str branch_id
    }
    class Product {
        +str product_id
        +str customer_id
        +str product_number
        +str product_type
        +Decimal current_balance
        +str currency
    }
    class TransactionRecord {
        +str transaction_id
        +str product_id
        +str customer_id
        +Decimal amount
        +Decimal fraud_score
        +str source_kind
    }
    class ProductMonthlySnapshot {
        +str product_id
        +date snapshot_month
        +Decimal closing_balance
        +Decimal balance_uncertainty_amount
    }
    User "1" --> "0..*" UserRole
    Role "1" --> "0..*" UserRole
    User "1" --> "0..1" CustomerUser
    Customer "1" --> "0..1" CustomerUser
    User "1" --> "0..1" Operator
    Branch "0..1" <-- "0..*" Customer : registration branch
    Customer "1" --> "0..*" Product
    Customer "1" --> "0..*" TransactionRecord
    Product "1" --> "0..*" TransactionRecord
    Branch "0..1" <-- "0..*" TransactionRecord
    Product "1" --> "0..*" ProductMonthlySnapshot
```

Cardinalities describe table constraints, not ORM relationship attributes. `UserRole` is a join table even though the application exposes a fixed-role profile contract. Staff and customer association tables remain separate. Identity audits reference actor/target users. Retired reviewer/catalog tables are historical data and provide no current operator authority.

### 5.2 Support domain and bank-action ledger

```mermaid
classDiagram
    class SupportCase {
        +str case_id
        +str transaction_id
        +str customer_id
        +str product_id
        +str status
        +str assigned_operator_sub
        +int claim_version
        +int case_version
        +int evidence_version
        +dict evidence_snapshot
        +str verdict
        +str effect_code
    }
    class SupportCaseEvent {
        +str event_id
        +str case_id
        +str event_type
        +str operator_sub
    }
    class CaseConversationSnapshot {
        +str case_id
        +list messages
        +datetime captured_at
    }
    class RuntimePosting {
        +str original_transaction_id
        +str case_id
        +str movement_id
        +str product_id
        +Decimal balance_delta
    }
    class CardProtection {
        +str product_id
        +str case_id
        +bool blocked
        +str rationale
    }
    class BankAction {
        <<SQLAlchemy Table>>
        +str action_id
        +str owner_key
        +str customer_id
        +int identity_version
        +str fingerprint
        +str encrypted_payload
        +str status
        +int version
        +str bank_reference
    }
    class BankActionEvent {
        <<SQLAlchemy Table>>
        +str event_id
        +str action_id
        +str status
        +int version
    }
    TransactionRecord "1" --> "0..*" SupportCase : source transaction
    Customer "1" --> "0..*" SupportCase
    Product "1" --> "0..*" SupportCase
    Operator "0..1" <-- "0..*" SupportCase : assigned reviewer
    SupportCase "1" --> "0..*" SupportCaseEvent
    SupportCase "1" --> "0..1" CaseConversationSnapshot
    SupportCase "1" --> "0..1" RuntimePosting
    TransactionRecord "1" --> "0..1" RuntimePosting : original entitlement
    TransactionRecord "1" --> "0..1" RuntimePosting : generated movement
    Product "1" --> "0..*" RuntimePosting : destination
    Product "1" --> "0..1" CardProtection
    SupportCase "1" --> "0..*" CardProtection
    BankAction "1" --> "0..*" BankActionEvent
    Customer ..> BankAction : customer_id checked by application
    User ..> BankAction : owner_key checked by application
```

`BankAction` and `BankActionEvent` are diagram names for the `actions`/`events` SQLAlchemy `Table` objects, not Python ORM classes. Their customer/owner identifiers have application checks but no declared customer/user foreign keys. Support cases and effects have schema-qualified foreign keys. All these support tables live under `support`; Identity's OAuth clients, codes, and access-token records live under `oauth`; core banking/Identity tables use the default schema.

Important invariants:

- A partial unique index permits at most one active support case per source transaction. A resolved transaction can be disputed again.
- `RuntimePosting.original_transaction_id` is the primary key, independently limiting compensation to one entitlement per original transaction across cases/retries.
- Runtime movements are separate `TransactionRecord` rows with `source_kind="runtime"`; source records remain unchanged.
- Effective balance is the ingestion-owned product anchor plus summed runtime deltas. Credit-card restitution reduces debt; eligible deposit restitution adds balance.
- Card protection is a separate product-scoped audited overlay. It does not prove blocking by an external processor.
- Bank-action retry keys are unique per owner. A second partial unique index deduplicates exact active intent fingerprints across fresh retry keys.
- Bank-action events are unique by action/version and contain status/time metadata, not private form parameters.

Shared metadata allows cross-domain constraints, but also means migrations and package consumers must evolve together. Alembic owns schema changes; application startup is not a migration/seeding mechanism.

## 6. Dispute intake, human review, and recorded effects

### 6.1 State machine

```mermaid
stateDiagram-v2
    [*] --> Preview: Owned read-only preview
    Preview --> NoCase: Decline or abandon
    Preview --> IN_REVIEW: Explicit signed proposal acceptance
    NoCase --> [*]

    [*] --> WAITING_USER_APPROVAL: Legacy/direct service intake
    WAITING_USER_APPROVAL --> IN_REVIEW: Customer approves
    WAITING_USER_APPROVAL --> RESOLVED: Customer declines; withdrawn

    IN_REVIEW --> IN_REVIEW: Exclusive operator claim; evidence capture
    IN_REVIEW --> RESOLVED_INVALID: Assigned operator invalid verdict
    IN_REVIEW --> PENDING_EFFECTS: Assigned operator valid verdict
    PENDING_EFFECTS --> PENDING_EFFECTS: Effect prerequisites unavailable
    PENDING_EFFECTS --> RESOLVED_VALID: Record authorized restitution
    RESOLVED --> [*]
    RESOLVED_INVALID --> [*]
    RESOLVED_VALID --> [*]
```

`Preview` and `NoCase` are conceptual workflow states, not persisted support-case status values. The table also admits `OPEN` for compatibility. New proposal acceptance creates the case, records consent/triage, optionally stores the intake snapshot, and commits directly to `IN_REVIEW`. The temporary pending status inside that transaction is not a separate customer-visible committed approval step.

Eligibility and triage are distinct. Intake requires an owned eligible card transaction, Approved status, the real-clock 365-day window, and no active case. Stored fraud score chooses fast-track, escalated, or insufficient-signal review. It never supplies a legitimacy verdict, and missing scores are never model-estimated. Recognition is an optional bounded historical lookup, not fraud detection or grounds to block intake.

### 6.2 Operator sequence

```mermaid
sequenceDiagram
    actor O as Operator
    participant UI as Operator workspace
    participant T as Transaction REST
    participant I as Identity
    participant D as PostgreSQL

    O->>UI: Open review queue
    UI->>T: GET /api/operator/support-cases with staff JWT
    T->>I: Verify active current operator
    T->>D: Read eligible queue
    T-->>UI: Cases
    O->>UI: Claim selected case
    UI->>T: POST claim
    T->>D: Conditional exclusive claim and evidence snapshot
    D-->>T: Assigned owner plus versions
    T-->>UI: Claimed case
    O->>UI: Submit verdict and rationale
    UI->>T: POST adjudicate with expected case/evidence versions
    T->>D: Lock and validate exact operator ownership and versions
    alt Invalid verdict
        T->>D: Record RESOLVED_INVALID and audit
    else Valid verdict
        T->>D: Record PENDING_EFFECTS
        T->>D: Validate original entitlement and destination
        alt Required financial prerequisites available
            T->>D: Atomically insert runtime movement/posting and resolve
        else Prerequisites unavailable
            T->>D: Retain PENDING_EFFECTS with controlled effect code
        end
    end
    T-->>UI: Persisted case and recorded effects
```

Claim/version checks prevent a generic operator from adjudicating another operator's case. Effect execution checks evidence freshness, source-kind/status, currency, positive amount, destination ownership/eligibility, and existing compensation. A debit-card refund uses an eligible owned Savings/Checking destination; it does not infer an account/card linkage. Ambiguity remains pending. Effect retry is an explicit operator endpoint, not automatic replay of the original user intake.

## 7. Protected bank-service actions

### 7.1 Responsibilities and exact operations

Service MCP tools report availability and point to `/service-requests`. They cannot submit mutations. The protected form supports:

| Operation | Validated parameters |
| --- | --- |
| `request_statement` | `product_number`, `month` in `YYYY-MM` format |
| `change_address` | `street`, `city`, `postal_code`, two-uppercase-letter `country` |
| `request_cheque_book` | `product_number`, quantity 25 or 50 |
| `update_kyc` | Bank verification reference; no raw identity document |

`ActionPreview` rejects extra fields, including arbitrary identities, URLs, or tool names. `ActionDecision.approve` requires an actual boolean. Statement/cheque ownership is checked at preview and again before dispatch. Address and KYC authority, bank step-up, and reference validation require the adapter's own bank-side controls.

### 7.2 Approval and dispatch sequence

```mermaid
sequenceDiagram
    actor C as Customer
    participant UI as Private ServiceRequests form
    participant B as BFF service-actions facade
    participant S as Service API
    participant L as ActionStore / PostgreSQL
    participant G as BankGateway
    participant K as Bank adapter

    C->>UI: Enter exact parameters
    UI->>B: POST preview with idempotency UUID
    B->>B: Verify current customer
    B->>S: Forward to fixed /api/actions/preview
    S->>S: Independently verify current customer
    S->>G: Authorize operation and owned product
    S->>L: Encrypt payload; insert/deduplicate intent and event
    L-->>UI: Public AWAITING_CONSENT receipt through S and B
    UI-->>C: Review exact volatile form values
    C->>UI: Check approval and press Approve
    UI->>B: POST action decision
    B->>S: Forward once
    S->>L: Claim owner/revision/expiry/status/version
    L->>L: Commit EXECUTING and event before dispatch
    L-->>S: Dispatch granted to one claimant
    S->>G: Execute saved encrypted intent
    G->>G: Revalidate owned product
    G->>K: POST /v1/banking/actions; Idempotency-Key = action UUID
    alt Valid completed or accepted receipt
        K-->>G: Status and opaque reference
        G-->>S: Verified adapter receipt
        S->>L: Finish COMPLETED or ACCEPTED; erase payload
    else Unknown or ambiguous adapter result
        G-->>S: Uncertain outcome
        S->>L: Finish UNCERTAIN; erase payload
    end
    S-->>UI: Public receipt through BFF
    Note over UI,K: Recovery reads the original action; no automatic mutation resend
```

### 7.3 State machine and failure semantics

```mermaid
stateDiagram-v2
    [*] --> AWAITING_CONSENT: Valid authorized preview
    AWAITING_CONSENT --> DECLINED: Explicit decline
    AWAITING_CONSENT --> EXPIRED: TTL elapsed and evaluated
    AWAITING_CONSENT --> EXECUTING: Atomic approved claim committed
    EXECUTING --> COMPLETED: Verified completed receipt
    EXECUTING --> ACCEPTED: Verified accepted receipt
    EXECUTING --> FAILED: Known rejection or unavailable before effect
    EXECUTING --> UNCERTAIN: Timeout or ambiguous response
    EXECUTING --> EXECUTING: Crash or ledger-finish failure; read-only recovery
    UNCERTAIN --> UNCERTAIN: Reconciliation required
    ACCEPTED --> ACCEPTED: Bank processing pending
    DECLINED --> [*]
    EXPIRED --> [*]
    FAILED --> [*]
    COMPLETED --> [*]
```

An atomic status/version update grants one application dispatch, and the bank must independently implement durable idempotency. These are not an end-to-end exactly-once guarantee: a bank success followed by a failed ledger write leaves `EXECUTING`. The implementation intentionally has no automatic completion callback, receipt polling worker, outbox dispatcher, or resend transition.

`ACCEPTED` means pending bank processing. `EXECUTING`, `UNCERTAIN`, and `ACCEPTED` retain active-intent deduplication, preventing a new retry key from blindly repeating the same unresolved intent. New approval requires the original identity revision; ledger ownership is stable across revisions so unresolved deduplication survives profile changes.

The adapter contract accepts only `completed`/`accepted` with a bounded opaque reference. HTTP success alone is insufficient. HTTP 400/401/403/404/422 are treated as definite rejection, so the bridge must guarantee no effect for those statuses. Conflicts, redirects, 5xx, invalid/oversized receipts, and unknown transport outcomes are uncertain. The separate bank adapter disables redirects and automatic retries.

Private payloads use Fernet; an independent secret fingerprints canonical operation/parameters. Finish/decline/expiry clears ciphertext. Owner ledger access expires unattended previews, but there is no implemented background retention sweep. Rows stranded in `EXECUTING` can still hold ciphertext. Encryption/fingerprint key rotation needs an explicit unresolved-row procedure; no multi-key decryption ring exists.

A reloaded preview has status/decline controls only. Exact parameters are not recoverable through public APIs; customers must decline it and create a new preview to review details again.

## 8. Data lifecycle and ingestion

```mermaid
flowchart LR
    CSV[Owner-supplied CSV source] --> Profile[EDA profile]
    Profile --> Scope[Scope selection]
    Scope --> Load[Scoped loader]
    CSV --> Load
    Load --> Dimensions[Dimension upserts and commit]
    Dimensions --> Days[Independent transaction-day commits]
    Days --> PG[(PostgreSQL)]
    Load --> Manifest[Checksums, scope and daily outcomes]
    Manifest --> Verify[Manifest-scoped verification]
    PG --> Verify
    CSV --> Verify
    PG --> Snapshots[Optional monthly reconstruction]
    Seed[Explicit Identity seed or bootstrap] --> PG
    Alembic[Explicit Alembic migration] --> PG
```

The orchestrator runs profiling, scope selection, loading, and verification in order with an explicit inclusive date window. Customer filtering scopes customers/products/transactions while branches remain a shared catalog. Requested customers must exist and transaction products must remain within scope. Authentication identities are provisioned separately rather than imported from financial CSVs.

Dimension upserts commit before transaction days. Each day commits or rolls back independently; later days can run after a failure. The manifest records checksums, normalized cohort, counts/adjustments, and per-day results. `completed_with_errors` can be verified only for successfully loaded dates; it is not full-window success.

Source ingestion preserves runtime transaction IDs. Product anchor balances/status can still be updated from source. Runtime posting/protection projections preserve their separate adjustments, but source-anchor reconciliation must avoid double counting if a future authoritative bank feed already includes those adjustments. Monthly reconstructed balances are estimates with explicit methods/uncertainty, not proof of historical bank balances or current UI usage.

Current fraud scores are imported source attributes; the application does not train or run a fraud model. Because dispute eligibility follows the real clock, an aging synthetic dataset can make every transaction ineligible even when date-relative tests pass.

## 9. Deployment and operations

### 9.1 Deployment view

```mermaid
flowchart TB
    Browser[Browser] --> Web
    subgraph Azure[Configured Azure target, not a verified live inventory]
        subgraph Plan[Shared Linux App Service plan]
            Web[Web static build and Node serving]
            BFF[Python Responses BFF]
            Identity[Python Identity]
            Account[Python Account]
            Transaction[Python Transaction]
            Service[Python Service]
            Probes[ResourceMetrics callbacks in Python HTTP processes]
        end
        subgraph AgentHost[Separate Foundry Agent process]
            Agent[Native Responses workflow and Agent Gateway]
            MCPG[MCP Gateway]
            LLMG[LLM Gateway and model admission]
            Policies[Execution guards, PII filters and session memory]
            Observe[Private agent, model and tool observations]
            Agent --> MCPG
            Agent --> LLMG
            Agent -. shared policies .-> Policies
            Agent -. metadata only .-> Observe
            LLMG -. usage and pricing coverage .-> Observe
        end
        Toolbox[Account, Transaction and Service Toolboxes]
        Models[Configured model endpoints]
        DB[(PostgreSQL banking and support state)]
        KV[Key Vault secrets and OAuth signing key]
        Monitor[Application Insights and Log Analytics]
        Storage[Provisioned storage account and container]
        Checkpoints[Native host checkpoint backend]
        BFF --> Agent
        MCPG --> Toolbox
        Toolbox --> Account
        Toolbox --> Transaction
        Toolbox --> Service
        LLMG --> Models
        Agent --> Checkpoints
        Policies -. bounded notes within checkpoint state .-> Checkpoints
        Identity --> DB
        Account --> DB
        Transaction --> DB
        Service --> DB
        Plan -. scoped managed identity access .-> KV
        Identity -->|remote signing| KV
        Probes -. resource gauges .-> Monitor
        AgentHost -. configured OTel export .-> Monitor
    end
    LLMG -. optional local pre-call allocations .-> BudgetFile[(Single-host allowance metadata file)]
    Observe -. optional local post-call aggregates .-> CostFile[(Single-host usage and cost metadata file)]
    Workbook[Importable operator workbook and KQL] -->|query ingested workspace data| Monitor
    RootAzd[Root azure.yaml and Terraform] -.-> Plan
    RootAzd -.-> DB
    RootAzd -.-> Storage
    AgentAzd[app/agent/azure.yaml] -.-> AgentHost
    AgentAzd -.-> Toolbox
    Service --> Bank[Owner-configured bank adapter]
```

The diagram shows the configured target, not a verified live inventory. Agent Gateway, MCP Gateway and LLM Gateway ship inside the one Agent process; no gateway App Services or ports are added. The root manifest now includes six sites: web, Identity, Account, Transaction, Service, and BFF. The agent has a separate azd root and Python 3.13 remote-build configuration. App Service backend definitions use Python 3.11; the web host uses Node 22. The native checkpoint backend is host-owned; no direct runtime dependency on the
Terraform storage container is established by the inspected code. Optional local
allowance/cost files require explicitly configured persistent single-host storage;
the hosted manifest does not invent a mount or turn independent replicas into a
shared ledger. The workbook is an importable artifact, not a provisioned monitoring
resource. Custom resource callbacks run in Python processes, not the Node frontend.
Agent process probes are registered with its own OTel meter.

Local orchestration now starts **seven processes**:

| Port | Process |
| --- | --- |
| 5170 HTTPS | Vite banking web |
| 8080 | Responses BFF |
| 8088 | Local Responses agent |
| 8070 | Account REST/MCP |
| 8071 | Transaction REST/MCP |
| 8072 | Service REST/MCP |
| 8091 HTTPS | Identity/OAuth |

Each Python component owns its configuration and installed `src/` package. Local tasks pin development profiles and local upstream routing. The task definitions include Windows PowerShell/path conventions; their presence does not prove portable startup on this checkout's macOS host.

### 9.2 Release and schema boundaries

Python CI performs frozen dependency installation, syntax compilation, tests, and generated deployment-requirements checks. Frontend CI runs npm installation, lint, optional type-check script, coverage tests, and build. Hosted CI also checks isolated noneditable packaging and offline evaluation paths. Service CI adds deterministic design-safety checks.

App Service source packaging stages the installed application and Shared packages. The hosted agent retains the `main.py` entrypoint and a noneditable application installation. Root App Service deployment and hosted agent deployment are separate operations. Database migrations and OAuth provisioning use an explicit protected manual workflow; neither startup nor automatic CD should silently migrate, seed, or register clients.

Synchronous business-session work is dispatched through synchronous handlers or worker-thread adapters where appropriate; the Service ledger itself is async. Resource limits, database connections, shared-plan capacity, and model concurrency still need measured load evidence. The prototype contains no general distributed job queue.

## 10. Evaluation, observability, and evidence limits

### Runtime observations, safety and Agent memory

The current implementation adds direct-extraction/tool execution gates while
preserving native consent middleware order and service ownership. Existing PII
filters now emit content-free transformation counts. Per-agent memory retains only
bounded redacted notes in the native owner/session-scoped checkpoint state; idle
expiry and fresh-turn recall avoid a competing full transcript store.

Agent/model/tool spans correlate execution latency and outcomes. Static prompt
versions and serialized input size are observed without exporting prompt text,
arguments, tool results or exception messages. Provider usage and versioned configured
prices produce cost estimates; unknown and incomplete observations are explicit.
Optional content-free monthly cost aggregates are distinct from gateway allowance
reservations. Shared collectors attach CPU/memory/disk/process probes to all Python
service meter providers. See the [feature operations guide](docs/observability-memory-safety.md)
and [Azure Monitor workbook](infra/observability/banking-workbook.json).

These features have deterministic and mocked-SDK regression coverage; they do not
establish real provider billing accuracy, cloud ingestion, hosted user isolation,
checkpoint erasure or container quota measurements.

### Usage estimates and observation data model

[The cost class model](docs/runtime-uml.md#4-cost-and-observation-class-model)
separates `AgentPolicy`/`ModelPricing`, pre-call `BudgetLedger` allocations and
post-call `CostLedger` aggregates. [The inference sequence](docs/runtime-uml.md#5-per-inference-admission-and-accounting-sequence)
shows admission denial, missing/invalid usage, absent cache prices, incomplete
streams and best-effort persistence. An allowance is not actual spend, and missing
cost is never zero. Prompt bodies and tool/customer content are absent from the
metadata rows and custom observations.

### Evaluation scope

| Verification layer | What it can establish | What it cannot establish alone |
| --- | --- | --- |
| Component pytest suites | Request validation, authentication fixtures, service rules, contract behavior | Live Identity/DB/network behavior or external bank effects |
| Service durable SQLite tests | Local ledger races, restart recovery, exact intent binding | PostgreSQL lock/index/transaction behavior under deployment contention |
| Frontend Vitest | Widget/form flow, controlled API failures, recovery-state behavior | Full browser accessibility, cross-tab behavior, or hosted end-to-end acceptance |
| Offline replay and design-safety evaluations | Deterministic scenario contracts, tool trace/scoring consistency, privacy/consent checks | General language understanding, calibrated semantic judgment, model grounding |
| Optional real-model capture/judging | Budgeted model evidence for explicitly selected synthetic workloads | Authorization correctness against real services, financial settlement, blanket production acceptance |
| Packaging/preflight/CI | Artifact/configuration consistency and selected startup prerequisites | Usable native OAuth or deployed customer isolation |

[docs/verification.md](docs/verification.md) records the v2 Agent/offline checks and preserves earlier component evidence. Unmodified component baseline counts were not all reproduced for the gateway update. It also reports existing full TypeScript diagnostics and frontend dependency advisories; treat these as historical findings until rerun, not a current dependency/security assessment.

Tracing uses shared OpenTelemetry utilities and HTTP client instrumentation with Application Insights configuration. Configuration is not proof of successful ingestion. Local debug tasks and Agent startup disable model message capture; log redaction still cannot be treated as a complete privacy filter. Hosted telemetry settings and checkpoint retention require separate review.

## 11. Findings and prioritized design follow-up

These are source-review findings and recommendations, not changes applied to runtime behavior.

| Priority | Finding and evidence | Consequence / recommended next step |
| --- | --- | --- |
| High | **Service secret references lack matching Terraform RBAC.** [infra/main.tf](infra/main.tf) assigns secret access to Account, Transaction, Identity, and BFF, but declares no Service principal secret-reader assignment, despite configuring its database/JWT/OAuth/bank-action Key Vault references. | A clean deployment can leave Service references unresolved unless access exists outside this module. Add explicit Service secret-scoped grants for its required secrets, review inherited grants, and validate resolution before enabling actions. |
| High | **Hosted configuration is ahead of acceptance.** [agent manifest](app/agent/azure.yaml) configures OAuth Toolboxes, while [hosted CD](.github/workflows/cd-hosted-agent.yaml) explicitly warns that banking-user/grant binding and two-user isolation are unverified. | Test actual caller/consent/grant binding, expiry, logout, linked turns, and two-customer isolation before considering hosted customer workflows accepted. A successful deployment cannot close this gate. |
| High | **External bank reconciliation is incomplete by design.** [actions](app/business-api/service/src/banking_service/actions.py) and [ActionStore](app/business-api/service/src/banking_service/action_store.py) preserve unresolved states but expose no completion/reconciliation workflow. | Keep the adapter disabled until bank-side idempotency, step-up, and accepted/uncertain operating procedures are agreed. Add only an explicitly designed, authorized reconciliation surface; do not introduce automatic resubmission. |
| Medium | **OAuth grant custody is process-local.** [OAuthClient](app/responses-bff/src/bff/identity/oauth_client.py) keeps pending state/grants in dictionaries. | Restart or requests routed across replicas can lose grant continuity. Define supported instance topology and recovery UX; a distributed custody store would require its own secure design. |
| Medium | **Public connectivity and shared database credentials remain.** [Terraform](infra/main.tf) enables public PostgreSQL access, an Azure-services firewall rule, and builds the shared database URL from the configured administrator identity. | This is a prototype network/privilege posture. Review private connectivity, least-privilege database roles, state access, and operational access before regulated deployment. |
| Medium | **Payload expiry is access-triggered, and crashes can retain ciphertext.** [ActionStore](app/business-api/service/src/banking_service/action_store.py) expires previews during create/recent and clears payloads on finish; no retention worker exists. | Define maximum retention and recovery for unattended expired previews and stranded executions. Coordinate key rotation with unresolved intents rather than rotating secrets independently. |
| Medium | **Cross-domain storage and Shared changes couple releases.** [Shared models](app/business-api/shared/src/banking_shared/models) and [migrations](app/business-api/data/alembic/versions) span Identity, banking, and support. | Use backward-compatible migrations and coordinated package/artifact checks; service deployment independence does not imply schema independence. |
| Medium | **Frontend type checking is optional in CI but absent in package scripts.** [Node CI](.github/actions/ci-node/action.yml) runs `typecheck --if-present`; [package.json](app/frontend/banking-web/package.json) has no such script. | A passing Vite build does not prove full TypeScript correctness. Resolve and baseline existing diagnostics, then make the type-check gate explicit. |
| Medium | **Global model spending requires a shared service.** The optional durable allowance ledger supports one host and its workers. Independent replica files cannot enforce a global monthly cap. | Keep monetary allocation disabled on horizontal deployments; configure provider-side controls or a shared transactional budget service before enabling a global cap. |
| Medium | **Recorded local financial effects need authoritative-feed reconciliation.** [runtime projections](app/business-api/shared/src/banking_shared/runtime.py) overlay postings on an ingestion-owned anchor; ingestion can replace that anchor. | Define how an upstream balance later incorporates an already-recorded adjustment to prevent double accounting. Existing collision protection alone is insufficient evidence. |
| Low | **Output privacy buffers answer text.** [PII output middleware](app/agent/src/app/guardrails/pii_output_middleware.py) holds text until masking and caps message size. | Set UI latency expectations and measure memory/timeout behavior under concurrent long answers; preserve masking guarantees when tuning streaming. |

### Suggested validation order

1. Align the approved architecture baseline with Service and correct deployment configuration/RBAC, keeping `BANK_BACKEND=unconfigured` until bank acceptance is ready.
2. Apply the reviewed migration to an approved PostgreSQL sandbox and exercise concurrent action claims, intake uniqueness, compensation entitlement, and crash/finish boundaries there.
3. Validate two-user current-Identity behavior across direct REST, local MCP, bank-action APIs, and case/operator authorization.
4. Validate hosted Toolbox and banking identity/grant binding independently of deployment success, with expiry/logout/continuation coverage.
5. Exercise the real adapter contract and manually reconcile accepted/uncertain outcomes, then complete browser, locale, telemetry/privacy, and load acceptance with explicit evidence.

## 12. Design conclusions

The strongest boundaries are deterministic and service-enforced: current identity checks at REST boundaries, owned-resource checks in business services, restricted specialist tools, persisted business consent, operator ownership/version checks, unique compensation entitlements, and bank-action dispatch claims. The model assists routing, information retrieval, and intake; it does not establish resource authority, dispute legitimacy, or bank completion.

The architecture baseline now includes Agent, MCP and LLM gateways. Remaining work is operational: making Service deployment self-contained, verifying hosted user binding, proving PostgreSQL contention behavior, reconciling external effects, and establishing production privacy/network/retention practices. The existing architecture can support those checks without introducing a vector database, another orchestration framework, or a generic mutation-capable conversational agent.
