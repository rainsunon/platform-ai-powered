# Service operations

The new Agent memory, AI cost estimates and observations do not approve Service
actions. Private form parameters stay outside chat, model prompts, memory and
custom telemetry; the encrypted action ledger and bank adapter keep their existing
exact-consent contract. See the [runtime UML](../../../docs/runtime-uml.md),
[privacy flow](../../../new-design.md#43-privacy-data-flow) and
[resource observations](../../../docs/observability-memory-safety.md#cpu-memory-disk-and-process-health).

Architecture v2: ServiceAgent accesses discovery through the in-process MCP
Gateway. [Gateway policy](../../../docs/gateways-v2.md) cannot approve or dispatch
bank actions. The `BankGateway` here remains the separate exact-consent bank adapter.

FastAPI + FastMCP service for statement requests, address changes, cheque-book
requests and KYC updates. Authenticated MCP tools discover the protected form;
mutations require exact browser consent through `/api/actions` and a configured
bank adapter. The default adapter is unavailable and never reports fabricated
submission.

The API stores encrypted previews and durable transition events in the existing
bank database. Every endpoint validates the current Identity profile; account
operations independently enforce ownership. Concurrent approval, crashes and
uncertain network outcomes never authorize automatic replay.

Read [the architecture and configuration guide](../../../docs/modified-design.md) for
API flow, adapter contract, secrets, migration and recovery behavior.

```sh
uv sync --locked
uv run --env-file .env uvicorn banking_service.main:app --port 8072
uv run python -m pytest tests -q
```

Use `.env.example` as the component template. Apply migration `20261227_0014`
before enabling `BANK_BACKEND=http`. Development port is 8072; production App
Service runs at 8080 behind TLS. The MCP mount is `/mcp`.
