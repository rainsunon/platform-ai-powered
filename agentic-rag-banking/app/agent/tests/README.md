# Agent tests

`runtime/` exercises the active FastAPI/LangGraph implementation. Run `uv run --directory app/agent python -m pytest` from the repository root.

The other files describe the retired Agent Framework/Foundry host. They are retained as historical migration references and require its incompatible dependency set; they are not part of the replacement runtime's acceptance suite. Account, Transaction, Identity, Service, BFF, frontend, and offline evaluation suites remain active. New end-to-end model, PostgreSQL, Redis, OAuth/SSE and provider acceptance must be recorded separately from isolated tests.
