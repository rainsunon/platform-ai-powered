# ADR 0013: Agent, MCP and LLM gateways

- Status: Accepted
- Date: 2026-12-27
- Supersedes: ADR 0001's two-specialist scope restriction

## Context

The user supplied `new-architecture-v2.png`, adding Agent, MCP and LLM gateways
around the existing coordinator, Account, Transaction and Service specialists.
The current source already includes Service discovery and protected Service forms,
while several architecture documents still describe only Account and Transaction.

## Decision

Implement three explicit boundaries within the existing Responses host:

1. Agent Gateway validates coordinator/specialist registration and owns construction
   of the allowed checkpointed handoff edges.
2. MCP Gateway centralizes the specialist-to-service route matrix and reuses existing
   authenticated direct MCP/Foundry Toolbox transports and tool allowlists.
3. LLM Gateway centralizes provider/model routing and enforces per-inference input
   and output limits. Strict per-agent YAML policy can opt into persistent monthly
   allocation admission using a configured fixed USD reservation per model call.

Keep the BFF/browser trust boundary, independent application JWT and MCP identity,
service-layer resource ownership, locale, native consent and mutation recovery.
Service MCP remains discovery-only; protected forms and the existing bank adapter
own exact business-action consent and dispatch. Transfers remain unavailable.

Keep banking and business-action state in PostgreSQL. The optional allocation
ledger is separate operational metadata, stored through SQLAlchemy in a durable
single-host SQLite file, with no prompts, identities or banking data. It uses
atomic allocations, integer microdollars and UTC calendar months; uncertain calls
retain reservations. It is not provider billing or a distributed spending service.

## Consequences

The gateways add no network service, port or cloud resource. Stable participant
names preserve checkpoint identity, while model clients and MCP sessions remain
request-scoped. Existing model environment settings retain their fallback behavior;
YAML model/provider settings override them per agent. Built-in limits also protect
workflow construction used outside the main host.

A configured invalid policy or unavailable allowance ledger fails closed. Monetary
allowances are disabled by default and require an explicit persistent path. A shared
transactional budget service is required before enforcing a global allowance across
multiple hosts; independent replica files cannot provide that guarantee. Provider
switches and hosted OAuth isolation still require runtime acceptance.

See [gateway operations](../gateways-v2.md) for policy schema and limitations.
