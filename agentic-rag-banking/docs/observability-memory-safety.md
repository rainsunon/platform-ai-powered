# Safety, memory, cost tracking and observability

The Agent host now combines deterministic execution guardrails, existing PII
redaction, bounded session memory and content-free OpenTelemetry observations.
All Python HTTP services also collect process and host resource metrics through
the shared meter-provider factory. Existing Azure Monitor / managed OTel exporters
remain the transport; no customer-facing monitoring endpoint is introduced.

## UML and system views

[Runtime UML](runtime-uml.md) is the detailed class/sequence/state companion to
this operations guide. Its views cover:

| Diagram | Scope |
| --- | --- |
| [Runtime classes](runtime-uml.md#1-runtime-class-model) | Provider ownership and distinct agent/chat/function middleware pipelines |
| [Guarded invocation](runtime-uml.md#2-guarded-agent-and-tool-sequence) | Consent, refusal, memory, redaction, inference and tool checks |
| [Memory states](runtime-uml.md#3-session-memory-lifecycle) | Owner/session binding, expiry, recall and native persistence |
| [Cost and observation classes](runtime-uml.md#4-cost-and-observation-class-model) | Versioned prices, allocation/usage rows and OTel instruments |
| [Inference accounting](runtime-uml.md#5-per-inference-admission-and-accounting-sequence) | Admission denial, incomplete usage and post-call estimates |

[The system component view](../new-design.md#21-system-and-component-diagram),
[privacy flow](../new-design.md#43-privacy-data-flow) and
[deployment view](../new-design.md#91-deployment-view) place these modules alongside
existing BFF, banking services, native checkpoint storage and exporter targets.
These are implementation/configuration views, not observed cloud topology.

## Execution and privacy boundaries

[Execution guardrails](../app/agent/src/app/guardrails/execution.py) refuse narrow,
direct requests to extract hidden prompts or credentials before model/tool dispatch,
with fixed en/es/pt responses in the authenticated locale. Ordinary password help
and mixed banking inquiries continue through the existing prompt policy. This
rule-based gate is not a general prompt-injection classifier.

Every tool execution also checks the registered agent's fixed tool routes and
bounds serialized arguments to 65,536 bytes. Cross-domain Toolbox prefixes and
unregistered functions fail before invocation. Native MCP consent remains the
outermost agent middleware, preserving its structured challenge transport.
Resource ownership, current identity, exact business consent and operator authority
remain service checks; a safety gate does not grant permission.

Existing input, copied model-context and buffered output PII filters remain active.
Memory redacts its own copy and removes long numeric identifiers. Observations count
redaction transformations without recording original/masked text, arguments, tool
results, customer identifiers, bearer grants or exception messages. Raw prompt/body
capture stays disabled, including local VS Code tasks. Redaction is heuristic;
arbitrary names/prose and checkpoint retention still need deployment-level privacy
controls. Sensitive form data remains outside chat and model context.

## Agent memory

[SessionMemoryProvider](../app/agent/src/app/context/session_memory.py) stores only
bounded, redacted user/assistant notes in native `AgentSession.state`. The host
persists that JSON-native state with its existing checkpoints. No second transcript
store, vector database, summarization model or cross-customer memory cache is added.

Memory is bound to the verified subject/customer and native session through an
owner tag. A changed owner/session or expired idle period clears the provider's
notes. Application identity-version partitioning continues at the BFF/host boundary.
Defaults are eight notes, 4,096 total text characters and a 3,600-second idle TTL.
Each agent gets its own provider state, including the coordinator.

When native workflow input already contains multiple historical user turns, the
provider does not inject another transcript. With fresh-turn input and retained
session state, it can supply bounded historical notes as explicitly untrusted
context. Memory never establishes current balances, resource ownership, approval,
bank completion or permission to replay a mutation. Financial facts require fresh
authorized tools. Notes include no structured function calls or consent capabilities.

TTL clears notes when memory is accessed; it does not erase old host checkpoints,
browser history or immutable dispute evidence. Configure checkpoint access,
encryption, retention/deletion and hosted isolation separately. Memory spans one
native conversation, not unrelated chats. Disable it with `AGENT_MEMORY_ENABLED=false`
without changing existing native checkpoint/continuation behavior.

## Prompt, agent, model and tool observations

[Runtime middleware](../app/agent/src/app/observability/runtime.py) emits correlated
`banking.agent`, `banking.model` and `banking.tool` spans. Model observations cover
every inference, including tool-result followups. Streaming measurements finish
once when the stream completes; interruption/close is marked error/cancelled, not
successful zero-cost inference. OpenTelemetry context is attached per stream pull,
so abandoned streams do not leak the active span into another request.

Agent spans carry a fingerprint of the static source instruction template, never
runtime/user text or a hash of customer messages. Model observations include the
configured provider/model, input size, usage and price coverage. A changed static
template changes its version. Read the versioned prompt definitions in
[the agent sources](../app/agent/src/app/agents/azure_chat) to inspect templates;
telemetry does not export internal instruction bodies.

| Signal | Instrument |
| --- | --- |
| Calls and outcomes | `banking.execution.calls`, grouped by agent/model/tool operation |
| Execution duration | `banking.execution.duration`, seconds |
| Model-bound input bytes | `banking.prompt.input_bytes` |
| Provider token usage | `banking.ai.tokens`, input/output/cached input separately |
| Configured-price estimate | `banking.ai.estimated_cost`, USD |
| Price/usage coverage | `banking.ai.usage`, with estimated/unpriced/missing/invalid/incomplete status |
| Safety, PII, memory and persistence events | `banking.safety.events`, controlled category/outcome labels |

Native MCP consent also emits a controlled `mcp_consent/required` event without
recording the consent URL or grant. Outcome `ok` means the observed call returned; it is not proof of business approval,
a successful dispute verdict or completed bank submission. Cached input is a subset
of input tokens: do not sum it again into total token usage. Do not add these
application counters to SDK-native token counters for the same calls. Trace sampling
can remove spans; use usage metrics or the optional ledger for cost aggregates.
No raw exception message, stack trace, prompt or function payload is added to these
custom spans. SDK/HTTP instrumentation still requires the existing exporter/privacy
controls and restricted access to the telemetry destination.

## AI cost tracker

[Cost tracking](../app/agent/src/app/observability/costs.py) is separate from the
v2 fixed monthly allocation guard. It uses completed provider `usage_details` and
owner-configured USD-per-million token prices. Example policy for a synthetic rate
card (replace with approved rates for the exact route):

```yaml
version: 2
agents:
  AccountAgent:
    max_tokens_per_request: 8000
    pricing:
      version: bank-approved-2026-12
      input_usd_per_million: "2.00"
      output_usd_per_million: "4.00"
      cached_input_usd_per_million: "0.50"
      cache_write_usd_per_million: "3.00"
```

Input and output prices are required together through the strict pricing object.
Cache reads/writes are subtracted from ordinary input before applying their own
rates. Reported reasoning tokens are already included in output and are not added
again. Reported cache usage without a cache rate yields unknown cost. Missing or
invalid token counts, missing pricing and interrupted streams also remain explicit
unknown/incomplete observations; none is converted into a free request. Prices are
not fetched or guessed. Tokenization, discounts, provider billing units, omitted
cache details, SDK retries and actual invoices can differ from these estimates.

Set Agent-only `AI_COST_DB_PATH` to enable optional persistent monthly aggregates.
The local metadata file stores UTC month, agent/provider/model, pricing version,
coverage status, call counts, token counts and estimated integer nanodollars. It
contains no customer/prompt/tool content. Updates are atomic across workers sharing
the file; totals survive restart. Per-call ledger estimates round to nine decimal
USD places. Startup validates the configured ledger; a later write failure emits a
controlled persistence event without replaying an already executed inference.

Read a report without creating/migrating the database:

```sh
cd app/agent
uv run python -m app.observability.costs --database /persistent/path/ai-costs.sqlite3 --month 2026-12
```

Like the allocation ledger, this metadata file supports one host with reliable local
locking. Separate replica files do not form a global ledger. OTel can aggregate
telemetry across hosts; invoice reconciliation and a shared financial-grade cost
service remain separate concerns. Banking state remains PostgreSQL and no banking
schema migration is required for these operational counters.

## CPU, memory, disk and process health

[Shared resource collectors](../app/business-api/shared/src/banking_shared/resource_metrics.py)
register with every HTTP service's existing meter provider and with the Agent's
OTel meter. Collection runs on the telemetry reader thread, uses nonblocking CPU
counter deltas and caches one snapshot per second. It does not create a polling
thread, inspect environment credentials or put I/O into an async request handler.

| Scope | Signals |
| --- | --- |
| Process | CPU utilization, RSS/virtual memory bytes, threads, open file descriptors where supported, uptime |
| Visible host | CPU utilization and logical CPU count, used/available memory and utilization |
| Selected filesystem | Used/free disk bytes and utilization; filesystem path is not exported |

Utilization is a ratio from zero to one. Process CPU is normalized to the visible
logical CPU count; it is not normalized to a container CPU quota. Host-visible
memory/CPU values can include other processes/containers. Container quota, Azure
plan capacity and browser performance are separate signals. CPU is omitted until
a delta baseline exists; unsupported/failed probes are omitted rather than emitted
as fabricated zero values. Do not sum repeated host gauges across services sharing
the same machine.

`BANKING_RESOURCE_METRICS_ENABLED=false` disables these custom resource probes.
`OBSERVABILITY_DISK_PATH` selects a local filesystem (default current directory).
psutil is explicitly declared in the Shared telemetry extra and the Agent project;
existing locked package versions and deployment pins are retained.

## Export and operator views

The Agent supports the existing `APPLICATIONINSIGHTS_CONNECTION_STRING` and managed
host OTel configuration. Hosted CD now forwards the optional Development Environment
connection-string value into the Agent manifest. It remains optional for managed
OTel; this does not provision or verify a destination. HTTP services retain their
existing Application Insights settings. `OTEL_SDK_DISABLED=true` is useful for
credential-free tests. The feature does not enable sensitive-body capture. The hosted manifest leaves
local ledger paths unset; only map those settings after provisioning an approved
persistent single-host filesystem.

The [Azure Monitor workbook](../infra/observability/banking-workbook.json) includes
prompt versions, execution calls/latency, usage/pricing coverage, estimates, safety
and memory events, resource charts and recent correlated spans. Import its JSON
through a new workbook's Advanced Editor and select the existing Log Analytics
workspace as the query resource. [Standalone queries](../infra/observability/queries.kql)
use workspace `AppMetrics` and `AppDependencies` tables over the last 24 hours.
Empty charts indicate no matching ingested data, not a verified zero-cost or healthy
system. The workbook has not been deployed or executed against a live workspace.

The artifact follows the documented [workbook JSON format](https://learn.microsoft.com/en-us/azure/azure-monitor/visualize/workbooks-samples)
and [AppMetrics schema](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/appmetrics).
Exporter configuration and local tests do not establish successful ingestion,
permissions, billing accuracy or production acceptance.
