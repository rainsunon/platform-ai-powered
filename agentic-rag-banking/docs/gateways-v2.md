# Architecture v2 gateways

[The v2 diagram](../new-architecture-v2.png) maps to three policy boundaries inside
the existing Responses agent host. They are installed Python modules, not additional
HTTP services. The BFF still owns browser authentication and chat forwarding.

```mermaid
flowchart TB
    UI[React chat] --> API[Responses BFF]
    API --> Coordinator[Coordinator]
    Coordinator --> AG[Agent Gateway]
    AG --> Specialists[Account, Transaction and Service specialists]
    Specialists --> MCP[MCP Gateway]
    MCP --> Servers[Fixed banking MCP allowlists]
    Coordinator --> LLM[LLM Gateway]
    Specialists --> LLM
    LLM --> Admission[Input/output bounds and optional fixed allocation]
    Admission --> Model[Configured model client]
    Model -. final usage .-> Usage[Private usage and price coverage observations]
    Admission -. optional pre-call reservation .-> Allowance[(Local allowance metadata)]
    Usage -. optional post-call aggregate .-> Costs[(Local cost metadata)]
    Coordinator -. shared policies .-> Safety[Request/tool guards and PII redaction]
    Specialists -. shared policies .-> Safety
    Coordinator -. per-agent context .-> Memory[Bounded native session memory]
    Specialists -. per-agent context .-> Memory
    Memory -. provider state .-> Checkpoints[Existing native checkpoints]
    Usage -. content-free OTel .-> Monitor[Configured observation destination]
    Safety -. event counts .-> Monitor
```

[Runtime UML](runtime-uml.md) expands the actual middleware inheritance,
owner/session memory lifecycle and per-inference accounting sequence. The gateway
view above is logical; the modules run inside the existing Agent host.

The HTTP Responses protocol, existing checkpoint IDs, specialist names, user
identity, locale, ownership and business-action consent contracts remain stable.
The screenshot's transfer-money box does not introduce a payment tool: transfers
remain unavailable. Service mutations continue through protected forms and their
separate bank adapter, outside model tool execution.

## Responsibilities and implementation

| Gateway | Implementation | Enforcement |
| --- | --- | --- |
| Agent Gateway | [agent.py](../app/agent/src/app/gateways/agent.py), invoked by [workflow construction](../app/agent/src/app/agents/azure_chat/hosted_workflow.py) | Exactly one coordinator and the three registered specialists; coordinator-only handoff edges; stable checkpointed workflow |
| MCP Gateway | [mcp.py](../app/agent/src/app/gateways/mcp.py) | Fixed specialist-to-service routes, existing tool allowlists, request-scoped connections, identity header providers and supplied-session handling |
| LLM Gateway | [llm.py](../app/agent/src/app/gateways/llm.py) | Provider/model selection, request-scoped client reuse, per-inference output and input limits, optional durable allocation admission |
| Policy | [policy.py](../app/agent/src/app/gateways/policy.py), [gateway-policy.yaml](../app/agent/gateway-policy.yaml) | Strict YAML schema, duplicate/unknown key rejection, bounded file size, no executable YAML tags |
| Allowance ledger | [budget.py](../app/agent/src/app/gateways/budget.py) | Atomic persistent allocations by agent and UTC calendar month; worker-thread I/O, no request content |

The existing `adapters/runtime_tools.py` remains the low-level direct-MCP/Foundry
Toolbox transport implementation. Specialist constructors retain injected sessions
for isolated evaluations. Production workflow construction resolves tools through
MCP Gateway before attaching them to specialists.

| Participant | MCP routes |
| --- | --- |
| `triage_agent` | No banking MCP tools; generated specialist handoffs only |
| `AccountAgent` | Account |
| `TransactionHistoryAgent` | Account context and Transaction |
| `ServiceAgent` | Service discovery only |

Missing Account/Transaction endpoints fail construction. An unconfigured Service
endpoint leaves ServiceAgent available without tools, preserving its existing
unavailability response. Hosted tools use the same gateway routes over scoped
Toolboxes. OAuth versus HMAC is an explicit transport setting; the gateway never
converts failed OAuth into HMAC. The business services still authenticate callers
and enforce customer ownership; this in-process gateway is not a network firewall.

## Configuration

Each component continues to load its own `.env`. Agent-only settings are:

| Setting | Default | Meaning |
| --- | --- | --- |
| `GATEWAY_POLICY_PATH` | Unset | Optional YAML path, resolved from the process working directory. Unset uses built-in limits. The hosted manifest selects the bundled `gateway-policy.yaml`. |
| `GATEWAY_BUDGET_DB_PATH` | Unset | Persistent local ledger file; required if any policy enables a monthly allowance. |
| Existing `*_MODEL_DEPLOYMENT_NAME`, `LLM_PROVIDER`, `CHAT_*`, endpoint/credential settings | Existing values | Continue to configure model transport and fallbacks. YAML provider/model overrides take precedence per agent. |

A complete policy can specify any subset of the four canonical participant names;
omitted participants receive the built-in limits. Example:

```yaml
version: 2
agents:
  ServiceAgent:
    provider: self-hosted
    model: bank-tool-capable-model
    max_tokens_per_request: 8000
    max_input_bytes: 256000
    monthly_budget: 500
    reservation_usd: "0.10"
```

`provider` accepts `foundry`, `openai` or `self-hosted`. Configure its corresponding
environment endpoint and server-side credential. The screenshot's Claude and Gemini
labels can be model names exposed by a compatible endpoint or Foundry deployment;
there is no native Anthropic or Gemini HTTP adapter. Tool calling, streaming and
consent behavior require provider acceptance before switching a deployed model.
No provider fallback or model-generated endpoint selection is performed.

`max_tokens_per_request` is the provider's maximum **output token** option for each
inference, including function/tool followups and resumed requests. It is not an
exact count of combined input and output tokens. A smaller positive caller limit
is retained. `max_input_bytes` separately bounds the UTF-8 JSON representation of
messages, instructions and function schemas; oversized input is rejected, never
silently truncated. Existing privacy middleware runs before admission. Input limits
also apply to tool-grounded followups. `AGENT_MAX_ITERATIONS` continues to bound
function-invocation iterations.

The policy file is credential-free and read once when constructing the host.
Changes require a restart/redeployment. A configured unreadable or invalid file
fails startup; it never silently falls back to unrestricted defaults. Unset policy
means 8,000 maximum output tokens and 256,000 serialized input bytes per inference
for all four participants. The bundled policy leaves monetary allowances disabled.

## Safety, memory and usage observations

All four participants now attach deterministic execution safety and content-free
agent/tool observations, alongside existing PII middleware. LLM Gateway observes
reported usage and configured-price cost estimates once per inference, including
streaming and followups. Optional `pricing` in each agent policy accepts a version,
input/output USD-per-million rates and optional cache read/write rates. Missing
usage or rates are explicit unknown costs. Optional `AI_COST_DB_PATH` retains
content-free monthly estimates; it does not replace the allocation ledger below.

Bounded redacted Agent memory uses native owner/session-scoped checkpoints, not a
second transcript store. [Feature operations](observability-memory-safety.md) defines
memory limits, guardrails, PII counts, cost reports and resource/trace dashboards.

## Monthly allocation semantics

`monthly_budget` and `reservation_usd` must be supplied together, with at most six
fractional USD digits and values at most USD 1 trillion. A zero monthly allowance rejects every inference. The LLM
Gateway atomically charges the fixed reservation **before each provider call**.
A USD 500 allowance with USD 0.10 reservations admits at most 5,000 inferences per
agent per UTC calendar month. A turn with three model inferences consumes three
reservations. Cancellation, timeout, disconnect or provider failure retains the
allocation because the remote cost may already have occurred. Admission failures
never dispatch a model request or automatically retry it.

This is an operator-configured allocation envelope, **not actual provider billing**.
Choose a reservation that covers the approved input/output envelope and provider
pricing if using it as a conservative spend control. The gateway does not calculate
invoice cost from missing usage, guess token prices or refund uncertain calls.

The optional ledger uses SQLAlchemy over a local SQLite metadata file, independent
of PostgreSQL banking tables and their Alembic migrations. It stores only month,
canonical agent name and allocated integer microdollars. It contains no prompts,
answers, banking identifiers, credentials or grants. Creating this metadata ledger
does not migrate, seed or connect to the bank database. It survives process restart;
atomic conditional increments prevent parallel workers sharing the file from
overspending. Deleting the file resets allowance history, so protect and retain it.

Use a durable local filesystem with reliable locking for **one host**, shared by
its workers. Ephemeral disks, separate per-replica ledgers, network filesystems and
horizontally scaled hosted allowances are not supported as a global spending cap.
Leave allowances disabled on those deployments until a shared transactional budget
service is available; use provider-side spending controls for global cost limits.
No persistent ledger path is invented by the hosted manifest. All filesystem/ledger
errors fail closed before inference.

## Deployment and verification

The three gateways ship with the existing agent artifact. There are no new ports,
App Services, Terraform resources, browser environment settings, banking database
migrations, credentials or OAuth connections. Local orchestration still has seven
processes including the Service backend. Redeploy/restart the Agent after source or
policy changes. The host ZIP must include `gateway-policy.yaml`, `src/`, `main.py`
and the standard package/dependency files. Native host state/checkpoint storage is
independent from the optional allowance ledger.

Run credential-free verification from the repository root:

```sh
OTEL_SDK_DISABLED=true uv run --directory app/agent python -m pytest tests -q
uv lock --check --directory app/agent
uv lock --check --project evals
```

[Gateway regressions](../app/agent/tests/test_gateways.py) cover invalid policies,
route denials, SDK model-call limits, tool followups, admission failures, concurrent
allocations, process restart, agent isolation and month separation. Existing
identity, consent, continuation and isolated MCP suites remain applicable. See
[verification](verification.md) for observed results; synthetic tests do not establish
provider compatibility, hosted OAuth binding or live bank acceptance.
