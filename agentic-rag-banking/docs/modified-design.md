# Service implementation within architecture v2

The Service design from `new-architecture.png`, now extended by
[`new-architecture-v2.png`](../new-architecture-v2.png), is implemented using the project's Microsoft
Agent Framework workflow. The sibling `agentic-banking-rag` supplied the patterns
for encrypted intents, exact consent, durable dispatch, owned recovery and privacy.
The existing Identity service, React application, structured banking database,
dispute workflow and native Responses checkpoints remain the integration points.

The current AI execution boundaries are Agent Gateway for registered handoffs,
MCP Gateway for specialist/tool routes and LLM Gateway for provider selection and
per-inference admission. They ship in the Agent process; see
[gateway configuration](gateways-v2.md). `BankGateway` below remains the separate
bank-action adapter and has its own exact-consent contract.

## Diagram mapping

| Diagram element | Implementation |
| --- | --- |
| Chat UI and API | React chat, Responses BFF, role checks, bounded validated requests |
| Bank authentication | Existing Identity JWT signature verification and uncached current-profile introspection |
| Coordinator / Agent Gateway | Request-scoped triage and validated coordinator-to-specialist handoff edges |
| MCP Gateway | Fixed Account/Transaction/Service route matrix over existing allowlisted, authenticated MCP transports; ownership checked inside services |
| LLM Gateway | Per-agent provider/model routing, output/input limits and optional durable single-host monthly allocations |
| Accounts Agent / MCP | Existing owned balance and account/card reads; card discovery now returns opaque aliases instead of PANs |
| Transaction Agent / MCP | Existing transaction/dispute reads and controls; statement discovery points to the protected form |
| Service Agent / MCP | Authenticated statement, address, cheque-book and KYC discovery; no mutation tool |
| New service actions | React `/service-requests` → BFF `/service-actions` → Service `/api/actions` → configured bank adapter |
| PII redaction | Browser prose/history minimization, BFF input minimization, model input copies, bounded output buffering and masked logging |
| Third-party / self-hosted LLM | Existing Foundry routing plus native OpenAI Chat Completions adapter; per-tier selection, timeouts and invocation limits |
| Session store and shared state | Native workflow checkpoints and continuation; bounded redacted per-agent notes remain in owner/session-scoped provider state |
| Execution guardrails | Direct extraction refusals and fixed tool-route/argument gates; native MCP consent remains outermost |
| AI usage and cost tracker | Reported token counts with versioned configured prices; unknown/incomplete cost stays explicit; optional local aggregates |
| Private observations | Static prompt versions and agent/model/tool spans; redaction, safety, memory and consent counts without payload capture |
| Resource observations | Shared Python process/visible-host CPU, memory, disk, threads, descriptors and uptime gauges |
| Evaluation suite | Existing offline suites plus 18 deterministic design privacy/consent checks in Service CI |

The diagram has structured banking MCP tools, so no new vector database, embedding
pipeline or LangGraph runtime is introduced.

[Runtime class, sequence and memory-state UML](runtime-uml.md) explains these
cross-cutting additions. [The updated system/deployment design](../new-design.md)
places the Agent, shared resource probes and optional operational ledgers. The
Service `BankGateway`, encrypted PostgreSQL action ledger and exact-consent state
machine below retain their distinct business responsibilities; memory or telemetry
cannot submit an action or establish bank completion.

## Protected action flow

1. The customer enters exact details in `/service-requests`. Sensitive form fields
   stay in volatile component state and never become chat messages, model context,
   browser storage or an action-list response.
2. Both BFF and Service verify the current customer identity. Statement and cheque
   requests also resolve the public `product_number` against that customer's owned
   Savings/Checking products, before preview and again before bank dispatch.
3. A preview encrypts its parameters with Fernet in `support.bank_actions`, records
   an audit event and expires after ten minutes. A separate secret HMAC fingerprint
   deduplicates the exact intent across newly generated retry keys.
4. The current view displays the exact private parameters for review. The customer
   must check the approval box and press Approve. A strict boolean decision is
   bound to the opaque action ID, owner, customer and original identity revision.
   Chat consent, MCP access authorization and generic tool approval cannot approve
   these bank actions.
5. An atomic version/status transition commits `EXECUTING` and its event **before**
   dispatch. Concurrent/repeated decisions cannot dispatch twice. The adapter uses
   the server action UUID as its bank idempotency key and never retries or follows
   redirects.
6. Only a verified bank receipt produces `COMPLETED` or `ACCEPTED`. Timeouts,
   malformed receipts, redirects, conflicts, 5xx and unknown failures produce
   `UNCERTAIN`. A crash after claim leaves `EXECUTING`; recovery reads the same
   receipt and never automatically replays the mutation.
7. Terminal outcomes discard the encrypted parameters. Expired pending previews
   discard them when the owner's ledger is accessed. Unattended expired rows remain
   encrypted until that access or an operator retention job. Audit rows contain
   status/version/time, without form parameters.

`ACCEPTED` means pending bank processing, not completion. Exact active intents in
`AWAITING_CONSENT`, `EXECUTING`, `UNCERTAIN` or `ACCEPTED` remain deduplicated. Bank
staff must reconcile unresolved requests through an authorized bank process;
there is no automatic resend or unsupported completion callback.

A restored pending preview has status/decline controls only. The customer must
first decline it and start a fresh preview to review exact details again. Current
identity revisions cannot approve old consent, and unresolved intent deduplication
survives identity changes because ledger ownership itself stays stable.

## Operations

| Operation | Exact parameters |
| --- | --- |
| `request_statement` | `product_number`, `month` (`YYYY-MM`) |
| `change_address` | `street`, `city`, `postal_code`, `country` (two uppercase letters) |
| `request_cheque_book` | `product_number`, `quantity` (25 or 50) |
| `update_kyc` | `verification_reference` issued by the bank's secure verification flow |

KYC intentionally accepts a bank verification reference, not identity documents or
raw document numbers in chat. Actual document collection, step-up verification,
reference ownership and regulatory validation belong to the bank integration.
Extra identity, URL, endpoint or arbitrary tool fields are rejected.

## Bank adapter contract and configuration

The supplied `.env.example` specified model/MCP endpoints, not a vendor mutation
API. No vendor endpoint, consent requirement or completion response was inferred.
The implementation exposes the following **internal adapter contract**. A real bank
sandbox/vendor bridge must implement it before live submission is enabled.

The Service process sends `POST {BANK_BASE_URL}/v1/banking/actions`, with
`Authorization: Bearer {BANK_API_KEY}` and `Idempotency-Key: {action_uuid}`:

```json
{
  "operation": "request_statement",
  "customer_id": "verified-customer-from-current-identity",
  "parameters": {"product_number": "100001", "month": "2026-12"}
}
```

The adapter must independently enforce the verified customer's authority,
operation support, any bank-required step-up/consent and durable idempotency.
A successful response is a JSON object with `status` equal to `completed` or
`accepted`, plus a nonempty opaque `reference` of at most 200 ASCII letters,
digits, underscores or hyphens. References must contain no personal information.
HTTP success alone is insufficient. An adapter returning 400/401/403/404/422 must
guarantee no effect was applied; 409 is treated as uncertain. Response bodies are
never returned as customer errors or model evidence.

Service `.env` (see the component `.env.example`):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Existing PostgreSQL database, using `postgresql+psycopg` |
| `AUTH_USERS_ENDPOINT`, `AUTH_INTERNAL_SECRET` | Current Identity introspection |
| `JWT_SECRET_KEY`, `JWT_ISSUER`, `JWT_AUDIENCE` | Existing application JWT contract |
| `BANK_BACKEND` | Defaults to `unconfigured`; set `http` only for a configured adapter |
| `BANK_BASE_URL` | HTTPS adapter base URL; loopback HTTP allowed for development |
| `BANK_API_KEY` | Server-only adapter credential |
| `ACTION_ENCRYPTION_KEY` | Fernet key, shared by every Service replica |
| `ACTION_FINGERPRINT_KEY` | Independent random secret, at least 32 characters |
| `ACTION_TTL_S` | Default 600 seconds; bounds 60–900 |

Do not rotate `ACTION_FINGERPRINT_KEY` while unresolved intents exist: stable
fingerprints prevent new retry keys from bypassing recovery. Coordinate encryption
key rotation with pending encrypted rows; this version does not implement a
multi-key decryption ring. Retain the correct key until pending ciphertext has
been disposed of. Never put either key or the bank credential in frontend settings.

BFF uses fixed `SERVICE_API_ENDPOINT` (local default `http://127.0.0.1:8072`). Agent
uses `SERVICE_MCP_URL`; Transaction needs no bank API credential to discover the
statement form. Hosted Service Toolbox access uses its own owner-configured
`service-mcp` OAuth connection and the existing `mcp.access` scope.

Terraform adds Service-only Key Vault references named `bank-api-key`,
`action-encryption-key` and `action-fingerprint-key`. Provision those secrets through
the existing owner-controlled process; Terraform does not read or upload them.
`bank_backend` defaults to `unconfigured`. Deployment templates include the Service
app, BFF endpoint and Agent toolbox. No cloud deployment was performed.

## Migration and local startup

Install declared dependencies in the affected components with `uv sync --locked`.
Use their component `.env.example` files, not one automatically shared root dotenv.
Apply the new migration to an approved database before enabling action previews:

```sh
cd app/business-api/data
uv run --env-file .env alembic upgrade head
```

Revision `20261227_0014` creates `support.bank_actions`,
`support.bank_action_events`, the idempotency constraint and partial active-intent
index. Runtime never creates production tables automatically. The tested SQLite
ledger is an isolated test database, not a production fallback.

Run the Service at port 8072, alongside the existing Identity, BFF, Account,
Transaction, Agent and frontend processes. The VS Code development stack includes
Service. For a standalone process from repository root:

```sh
uv run --project app/business-api/service --env-file app/business-api/service/.env uvicorn banking_service.main:app --port 8072
```

The protected browser page is `/service-requests`, available in English, Spanish
and Portuguese. Its API uses the existing browser JWT contract. The reference
project's alternative OIDC/browser-storage architecture was not substituted for
this project's stronger current-identity checks.

## Privacy and verification boundaries

Deterministic redaction covers checksummed PANs, email, phone, government-ID
patterns, contextual names/addresses, structured known private fields, credentials,
private key blocks and connection URLs. Overlapping detections do not leave raw
fragments. This is bounded pattern/checksum filtering, not universal entity
recognition. Short authorized account references, amounts, dates and signed
protocol capabilities retain their established semantics.

Card suffix discovery returns an opaque owner-scoped alias; resolving the alias
still requires an owned product read. It is not an authorization credential. Model
input filtering also refuses to preserve a raw PAN as a protocol product number.
User prose is minimized before transport/history and model messages are sanitized
again. Existing native checkpoints can hold trusted structured tool state and
consent capabilities; their access, encryption and retention remain the deployment
store's responsibility. Private service-form payloads never enter those stores.

The request body limit is enforced before parsing, including chunked bodies.
Validation responses omit raw submitted inputs. Service errors and receipts use
`Cache-Control: no-store`. Logs redact common secrets and avoid raw exception text.
See [verification.md](verification.md) for checks and remaining environment limits.
