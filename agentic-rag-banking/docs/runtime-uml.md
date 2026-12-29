# Runtime UML: safety, memory, costs and observations

These Mermaid diagrams describe the implemented Python runtime after the v2
feature additions. [The system design](../new-design.md) owns the application,
banking-domain and deployment views; [the feature guide](observability-memory-safety.md)
owns configuration and operational limits. Solid sequence arrows represent calls
or returned data. Optional ledgers, checkpoint state and exported telemetry have
separate responsibilities.

| View | Purpose |
| --- | --- |
| [Runtime class model](#1-runtime-class-model) | Agent-owned middleware/providers and native session state |
| [Guarded execution sequence](#2-guarded-agent-and-tool-sequence) | Consent, refusal, memory, model privacy, tool checks and response handling |
| [Memory lifecycle](#3-session-memory-lifecycle) | Owner/session isolation, idle expiry and bounded recall |
| [Cost and observation classes](#4-cost-and-observation-class-model) | Admission allocations, usage estimates, metadata rows and resource gauges |
| [Inference accounting sequence](#5-per-inference-admission-and-accounting-sequence) | Pre-call reservation versus post-call usage/cost classification |

## 1. Runtime class model

Method signatures are abbreviated to the arguments relevant to each view; the
linked source modules remain the API reference.

```mermaid
classDiagram
    class Agent {
        +middleware
        +context_providers
        +run(messages, session)
    }
    class AgentSession {
        +session_id
        +state
        +to_dict()
        +from_dict(data)
    }
    class ContextProvider
    class UserProfileProvider
    class SessionMemoryProvider {
        +before_run(context, state)
        +after_run(context, state)
        -_owner(context)
        -_validate(state, owner)
    }
    class AgentMiddleware
    class ToolboxConsentMiddleware
    class AgentObservationMiddleware
    class RequestGuardrailMiddleware
    class RefusalLocaleMiddleware
    class PIIOutputGuardrailMiddleware
    class ChatMiddleware
    class ModelInputPrivacyMiddleware
    class LLMAdmissionMiddleware
    class ModelObservationMiddleware
    class FunctionMiddleware
    class ToolboxCallConsentMiddleware
    class ToolObservationMiddleware
    class FunctionSafetyMiddleware
    class Observer

    Agent "1" o-- "0..*" ContextProvider : owns providers
    Agent ..> AgentSession : receives native session
    ContextProvider <|-- UserProfileProvider
    ContextProvider <|-- SessionMemoryProvider
    SessionMemoryProvider ..> AgentSession : stores bounded JSON notes
    SessionMemoryProvider ..> Observer : memory event counts
    Agent "1" o-- "0..*" AgentMiddleware
    Agent "1" o-- "0..*" ChatMiddleware
    Agent "1" o-- "0..*" FunctionMiddleware
    AgentMiddleware <|-- ToolboxConsentMiddleware
    AgentMiddleware <|-- AgentObservationMiddleware
    AgentMiddleware <|-- RequestGuardrailMiddleware
    AgentMiddleware <|-- RefusalLocaleMiddleware
    AgentMiddleware <|-- PIIOutputGuardrailMiddleware
    ChatMiddleware <|-- ModelInputPrivacyMiddleware
    ChatMiddleware <|-- LLMAdmissionMiddleware
    ChatMiddleware <|-- ModelObservationMiddleware
    LLMAdmissionMiddleware --> ModelObservationMiddleware : delegates admitted inference
    FunctionMiddleware <|-- ToolboxCallConsentMiddleware
    FunctionMiddleware <|-- ToolObservationMiddleware
    FunctionMiddleware <|-- FunctionSafetyMiddleware
    AgentObservationMiddleware --> Observer
    ToolObservationMiddleware --> Observer
    ModelObservationMiddleware --> Observer
```

Providers belong to `Agent`; `AgentSession` holds their JSON state rather than
owning provider instances. `execution_middlewares()` and
`configured_memory_providers()` attach the shared implementations to the
coordinator and three specialists. The specialist construction wrappers do not
inherit from framework `Agent`.

For specialists with MCP tools, `ToolboxConsentMiddleware` remains the outermost
agent middleware. Agent, chat and function middleware form distinct framework
pipelines; the class diagram does not imply one flat execution list. Ownership,
current identity and exact business-action consent remain business-service rules.

## 2. Guarded Agent and tool sequence

This view expands one specialist invocation. The coordinator also uses request
safety, memory and model admission, and can call only registered handoff tools.
Native OAuth discovery can happen during host preparation; deferred challenges
are surfaced by the selected specialist's outer consent middleware.

```mermaid
sequenceDiagram
    participant H as Responses host
    participant C as Native MCP consent
    participant A as Agent observations and request guard
    participant M as Profile and session memory
    participant P as Model input privacy
    participant L as LLM admission and observations
    participant V as Configured model client
    participant T as Tool observations and safety
    participant S as Authorized MCP service
    participant O as Locale and output privacy
    participant K as Native checkpoints

    H->>C: Run selected specialist
    alt Deferred OAuth consent required
        C-->>H: Structured consent challenge
        C-->>C: Count consent event without URL or grant
    else Connection ready
        C->>A: Begin guarded Agent invocation
        A->>A: Trace static prompt version and check direct extraction
        alt Direct extraction request
            A-->>H: Fixed refusal in verified locale
            Note over A,S: No model inference or banking tool invocation
        else Continue supported inquiry
            A->>M: Resolve verified profile and provider state
            M->>M: Validate owner, session, idle TTL and note bounds
            alt Fresh-turn input and eligible prior notes
                M-->>A: Redacted notes marked as untrusted history
            else Native input already carries multiple user turns
                M-->>A: Keep native history without duplicate recall
            end
            loop Each model inference, including tool followups
                A->>P: Copy and minimize model-bound context
                P->>L: Sanitized messages, instructions and tool schemas
                L->>L: Enforce input/output limits and optional allocation
                L->>V: Dispatch admitted inference with model span
                V-->>L: Model output and available usage details
                L-->>A: Observe usage or incomplete status once
                opt Model requests an approved banking tool
                    A->>T: Function invocation through native approval controls
                    T->>T: Validate fixed route and argument byte limit
                    T->>S: Existing selected MCP identity transport
                    S->>S: Authenticate and enforce resource ownership and consent
                    S-->>T: Authorized result or controlled failure
                    T-->>A: Return tool result with content-free span
                    Note over A,L: Tool-result prose is filtered again before the next inference
                end
            end
            M->>M: Redact and bound completed conversational notes
            A->>O: Finalize assistant response
            O->>O: Apply locale and buffered prose masking
            O-->>H: Guarded response and unchanged structured capabilities
            H->>K: Persist native workflow and session state
            H-->>H: Return Responses events through BFF
        end
    end
```

The sequence shows logical hooks, not a claim that raw model output is released
before finalization. Streaming spans use per-pull context and finish once on
completion, error or close. Consent, cancellation and uncertain financial outcomes
never authorize automatic replay. Native checkpoint failure/retention behavior is
independent from the bounded memory provider.

## 3. Session memory lifecycle

```mermaid
stateDiagram-v2
    [*] --> Disabled: AGENT_MEMORY_ENABLED is false
    Disabled --> [*]: Native checkpoints still operate
    [*] --> Validating: Provider before_run
    state "Validate verified owner, session and idle TTL" as Validating
    state "Empty provider notes" as Empty
    state "Valid bounded notes" as Ready
    state "Recall untrusted redacted notes" as Recall
    state "Keep native full history" as NativeHistory
    state "Await completed Agent response" as Running
    state "Redact and bound latest user and assistant notes" as Updating
    state "JSON state held by AgentSession" as Saved
    state "Native host checkpoint" as Checkpoint

    Validating --> Empty: Missing, malformed, expired or mismatched state
    Validating --> Ready: State valid
    Ready --> Recall: Fresh-turn input and distinct prior notes
    Ready --> NativeHistory: Multiple historical user turns
    Ready --> Running: No eligible recall text
    Empty --> Running: No prior memory context
    Recall --> Running
    NativeHistory --> Running
    Running --> Updating: Provider after_run
    Updating --> Saved: Apply entry and total text bounds, refresh idle timestamp
    Saved --> Checkpoint: Host persists session with workflow
    Checkpoint --> Validating: Later invocation or restore
```

Defaults are eight notes, 4,096 total note-text characters and a 3,600-second idle
TTL. The owner tag includes verified subject/customer and native session; BFF
partitioning also retains the current identity revision. No owner tag or note body
is exported as a metric label. Clearing notes on access does not delete historical
checkpoints, immutable case evidence or browser history. No cross-chat shared
memory or standing financial approval is created.

## 4. Cost and observation class model

```mermaid
classDiagram
    class LLMGateway {
        +route_for(agent, deployment, name)
        +client_for(route, project_endpoint, credential)
        +middleware_for(agent)
    }
    class GatewayPolicy
    class AgentPolicy {
        +max_tokens_per_request
        +max_input_bytes
        +monthly_budget
        +reservation_usd
        +pricing
    }
    class ModelPricing {
        +version
        +input_usd_per_million
        +output_usd_per_million
        +cached_input_usd_per_million
        +cache_write_usd_per_million
    }
    class LLMAdmissionMiddleware {
        +process(context, call_next)
    }
    class BudgetLedger {
        +reserve(agent, budget, amount)
    }
    class ModelObservationMiddleware {
        +process(context, call_next)
    }
    class UsageCost {
        +input_tokens
        +output_tokens
        +cached_tokens
        +cache_write_tokens
        +estimated_usd
        +status
    }
    class CostLedger {
        +record(agent, provider, model, pricing_version, usage)
    }
    class _Allocation {
        +month
        +agent
        +micros
    }
    class _MonthlyCost {
        +month
        +agent
        +provider
        +model
        +pricing_version
        +status
        +calls
        +input_tokens
        +output_tokens
        +cached_tokens
        +cost_nanos
    }
    class Observer {
        +call(context, call_next)
        +event(category, outcome, count)
    }
    class ResourceMetrics {
        +sample()
    }
    class Tracer
    class Meter

    LLMGateway --> GatewayPolicy
    GatewayPolicy "1" o-- "0..4" AgentPolicy
    AgentPolicy "1" o-- "0..1" ModelPricing
    LLMGateway ..> LLMAdmissionMiddleware : creates per participant
    LLMAdmissionMiddleware ..> BudgetLedger : optional before dispatch
    BudgetLedger ..> _Allocation : atomic monthly microdollars
    LLMAdmissionMiddleware --> ModelObservationMiddleware : admitted call only
    ModelObservationMiddleware ..> ModelPricing : estimate_usage input
    ModelObservationMiddleware ..> UsageCost : estimate_usage result
    ModelObservationMiddleware ..> CostLedger : optional after inference
    CostLedger ..> _MonthlyCost : aggregate integer nanodollars
    ModelObservationMiddleware --> Observer
    Observer --> Tracer : private execution spans
    Observer --> Meter : usage, durations and safety counters
    ResourceMetrics --> Meter : observable resource gauges
```

`_Allocation` and `_MonthlyCost` are operational metadata tables in optional local
SQLite files. They are not PostgreSQL banking tables and contain no customer,
prompt or tool payload. Their files can be independently configured; neither
establishes a distributed multi-host ledger. Memory belongs in native session
state, outside both tables.

Budget reservations use fixed configured amounts before dispatch. Usage estimates
use provider counts and versioned rates after inference. Cached reads/writes are
priced separately from ordinary input; reasoning counts are not added again to
reported output. `Observer` can emit metrics without either local file. Resource
metrics are collected by OTel readers for Python services and the Agent; supported
process/visible-host probes do not measure container quotas or browser CPU.

## 5. Per-inference admission and accounting sequence

```mermaid
sequenceDiagram
    participant P as Model input privacy
    participant L as LLMAdmissionMiddleware
    participant B as BudgetLedger
    participant O as ModelObservationMiddleware
    participant V as Model client
    participant E as estimate_usage
    participant C as CostLedger
    participant T as OTel meter and tracer

    P->>L: Sanitized inference input
    L->>L: Measure input bytes and cap output tokens
    alt Input exceeds configured limit
        L-->>T: Controlled input_limit event
        L-->>P: Reject without provider dispatch
    else Input admitted
        opt Monthly allocation configured
            L->>B: Atomically reserve fixed amount for agent and UTC month
            B-->>L: Admission or controlled denial
        end
        alt Allocation denied or unavailable
            L-->>T: Controlled allowance_denied event
            L-->>P: Stop without inference or cost estimate
        else No allocation configured or reservation committed
            L->>O: Execute observed inference
            O->>V: Request configured model
            V-->>O: Final response, failed call or stream close
            O->>E: Available usage and configured pricing
            alt Inference failed, cancelled or incomplete
                E-->>O: No reliable completed usage estimate
                O->>O: Classify incomplete
            else Required input or output usage missing
                E-->>O: missing_usage and no USD estimate
            else Cache usage invalid
                E-->>O: invalid_usage and no USD estimate
            else Prices absent
                E-->>O: unpriced and no USD estimate
            else Reported cache tokens lack their price
                E-->>O: incomplete_cache_pricing and no USD estimate
            else Usage and price card valid
                E-->>O: estimated USD and token counts
            end
            O-->>T: Record usage status, known counts and optional USD estimate once
            opt AI_COST_DB_PATH configured
                O->>C: Atomic monthly aggregate with explicit coverage status
                alt Write succeeds
                    C-->>O: Stored without customer content
                else Write fails
                    C-->>O: Persistence failure
                    O-->>T: Controlled cost_persistence event
                    Note over O,V: Do not replay an already executed model call
                end
            end
            O-->>L: Return original result or propagate controlled failure
            Note over L,B: Reserved allowance stays charged after uncertain dispatch
        end
    end
```

The classification labels reflect `estimate_usage()` plus the observation
middleware's `incomplete` override. Output streams are finalized once even when a
consumer asks for the final response repeatedly. Missing cost is not zero cost.
These are configured-price estimates, not provider invoices; the budget guard is
an independent admission control. [Verification](verification.md) records observed
offline checks and remaining runtime acceptance gaps.
