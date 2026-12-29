# Architecture verification

Validation was performed locally on synthetic fixtures. No live bank API, customer
database, model endpoint, cloud deployment or OAuth connection was exercised.

## Documentation and UML alignment — 2026-12-27

The documentation-only follow-up aligns the system component, runtime class,
end-to-end chat, privacy-flow and deployment diagrams with the implemented safety,
PII, session-memory, usage/cost and resource-observation modules. The new
[runtime UML catalog](runtime-uml.md) adds focused class, guarded-call, memory-state
and inference-accounting views. Related component guides now reference the same
boundaries; stale guidance enabling raw local message capture and a broken local
telemetry-skill link were corrected.

Checks cover Markdown code-fence balance, local links and feature anchors, Mermaid
sequence-block/class-state structure, and referenced runtime class/method names
against Python source. A Mermaid rendering engine was unavailable, so these are
structural/source checks rather than browser-rendered diagram acceptance.
Application suites were not rerun for this documentation-only change; executable
results below remain recorded evidence from the implementation task.

## Safety, memory, costs and observability — 2026-12-27

This update adds deterministic execution safety, redaction observations, bounded
native session memory, usage-based cost estimates and process/host resource metrics.
Validation used synthetic databases, in-memory exporters and mocked SDK HTTP only.
No real model, banking database, cloud deployment or live workspace query was used.

| Check | Observed result |
| --- | --- |
| Agent suite | 421 passed, 3 skipped, 1 expected failure |
| Account suite, including shared resource collector tests | 183 passed, 1 skipped |
| Transaction suite | 314 passed, 17 skipped |
| Service suite | 44 passed |
| Identity suite | 279 passed |
| Responses BFF suite | 270 passed |
| Offline evaluations | 250 passed |
| Hosted preflight and evaluation-report Node tests | 30 passed |
| Final safety/consent/gateway/memory/cost focused regression | 99 passed |
| Final cost report and SDK observation regressions | 16 passed |
| Agent, Evals, BFF and all five business-project lock checks | All eight offline lock consistency checks passed |
| Agent hosted requirements | Frozen export matches the committed artifact |
| Agent packaging | Offline wheel build and noneditable safety/memory/observation imports outside checkout passed |
| Static artifact checks | Python safety checks, function annotations, YAML, documentation links and 13-panel workbook JSON passed |

The seven Python suites plus Node checks contain 1,791 passing cases; focused
reruns above are overlapping checks, not additional unique cases. Identity and BFF
run with `OTEL_SDK_DISABLED=false` because they assert in-memory trace/metric output;
other credential-free suites use their documented disabled/export-free setup.
The BFF metric test now selects its counter by name rather than depending on
instrument ordering, since resource gauges share the provider.

The SDK integration checks correlate actual agent/model/tool middleware over a
mock HTTP transport, count tool-result followup usage once, and restore memory
through native `AgentSession.to_dict/from_dict`. Error/closed streams retain explicit
incomplete usage. Tests cover price/cache accounting, no exception/body export,
owner/session isolation, expiry, fixed tool routes and resource sampling.

Existing module-startup and weak-key-fixture warnings remain. Skipped PostgreSQL,
optional evaluation and hosted checks do not establish live acceptance. The workbook
has been validated as an artifact, not imported or run against Azure. Real exporter
ingestion, invoice accuracy, checkpoint retention/isolation and container quotas
remain unverified.

Full App Service `uv pip compile` re-resolution could not run offline: required
pinned package metadata (including FastMCP) is absent from the available cache.
All existing backend artifacts already pin the newly explicit psutil dependency to
`7.2.2`; those pins and all lock metadata were verified without changing versions.
Repeat the deployment-requirements compile check with registry access in CI.

## Architecture v2 gateway update — 2026-12-27

The gateway update was verified against this checkout without a running stack,
model/provider requests, banking database writes or cloud operations.

| Check | Observed result |
| --- | --- |
| Agent suite, including 40 gateway regression cases | 380 passed, 3 skipped, 1 expected failure |
| Offline evaluation suite | 250 passed |
| Hosted preflight and evaluation-report Node tests | 30 passed |
| Agent and evaluation lock consistency | Both `uv lock --offline --check` checks passed |
| Hosted dependency artifact | Frozen export matches `app/agent/requirements.txt` |
| Agent wheel | Built offline; includes all gateway modules and existing logging asset |
| Installed wheel imports outside checkout | All five gateway modules loaded from the temporary noneditable installation; logging asset and bundled source policy validated |
| Python static checks | Ruff syntax/undefined-name/unused-import checks passed for gateway and changed Agent modules |
| Current design links | Local links in README, architecture map, both root design documents, gateway guide, Service design and ADR 0013 resolve |

Gateway regressions use synthetic SDK HTTP transports for ordinary inference,
streaming and tool-result followups. They verify fixed-route denials, strict YAML,
output/input admission, no provider dispatch on exhausted/unavailable allowances,
concurrent single-host allocation, restart persistence, UTC month separation and
cancellation behavior. Monetary allowance is a fixed reservation, not observed
provider billing. Separate hosted replicas cannot use independent ledger files as
a global monthly spending cap. The supplied policy keeps allocations disabled.

Hosted deployment, browser acceptance, real provider compatibility and global
spending enforcement were not established. Terraform CLI is unavailable here;
the only Terraform edit for v2 corrects the existing site-count descriptions.
CI configuration now packages/validates the policy and selects Agent checks when
it changes; these local checks do not establish a successful remote CI execution.

## Prior Service implementation baseline

The remaining component results below are previously recorded evidence; those
unmodified component suites were not all rerun for the gateway update.

| Check | Result |
| --- | --- |
| Agent suite | 340 passed, 3 skipped, 1 expected failure; 52 targeted privacy tests also passed |
| Account suite | 179 passed, 1 skipped |
| Transaction suite | 314 passed, 17 skipped |
| Service suite | 44 passed |
| Responses BFF suite | 270 passed |
| Identity suite | 279 passed |
| Data suite | 182 passed |
| Offline evaluations plus Agent replay consumers | 285 passed |
| New deterministic design evaluation | 18/18 passed, zero model calls and bank calls |
| React/Vitest | 1,246 passed across 57 files |
| ESLint | Passed, 12 existing Fast Refresh warnings |
| Vite production build | Passed; existing bundle-size warning |
| Hosted preflight/report Node tests | 30 passed |
| Isolated hosted source package | Non-editable install, `import main`, Shared import and packaged logging assets passed |
| Python syntax check | 201 files passed at the time of the check |
| New PostgreSQL migration SQL | `20261017_0013:head` rendered successfully without connecting to a database |

The Service tests exercise encrypted-at-rest payloads, exact idempotency binding,
concurrent durable SQLite approvals (one dispatch), restart recovery, consent
expiry, declined requests, owner isolation, identity-revision changes, strict
boolean decisions, safe validation errors, uncertain timeouts and bank receipt
validation. SQLite is a test fixture, not PostgreSQL acceptance evidence.

BFF tests cover current-identity introspection on every request, customer-only
access, fixed downstream routes, no mutation retries, and history/continuation
partitioning across customer and identity revisions. React tests cover exact form
submission, review and explicit consent, restored previews without approval,
request cancellation, receipt validation and uncertain network results.

The self-hosted adapter was exercised through the installed SDK against a local
mock HTTP transport and called `/v1/chat/completions`; no Responses request or real
model inference was made. Provider quality, hosted native OAuth isolation and bank
step-up requirements require separate sandbox acceptance.

The dependency manifests and lockfiles were refreshed. The hosted export uses the
same non-editable/no-header flags as CI. Packaging stages both requirements and
project source settings consistently, then restores both. No staging residue is
left in the source project.

## Remaining checks and existing findings

- Apply migration `20261227_0014` to an approved PostgreSQL sandbox and verify the
  concurrent dispatch path there. Historical revision `20261003_0006` uses live
  schema inspection, so rendering the entire migration chain offline is unsupported;
  the new revision's standalone SQL renders successfully.
- Configure the real bank adapter and its server-only secrets, then exercise all
  four operations, customer ownership, bank-required consent/step-up, durable bank
  idempotency and accepted/uncertain reconciliation. The adapter defaults to
  `unconfigured`; no synthetic success fallback exists.
- Validate actual hosted Toolbox connections, banking-user isolation, checkpoint
  storage access/encryption/retention and end-to-end browser behavior in the target
  deployment. These were not established by local unit tests.
- Terraform CLI/provider validation and plan were not run in this environment.
- Full `tsc --noEmit -p tsconfig.app.json` still reports **15 existing errors** in
  unrelated financial/OAuth/widget/dispute code and tests. The same command against
  the pre-change frontend snapshot reports the same 15 diagnostic locations. No
  new service-form/API/privacy diagnostic location was introduced. Vite and Vitest
  pass, but they do not replace a successful full TypeScript check.
- `npm ci` reported 17 advisories in the existing frontend lockfile (11 moderate,
  4 high, 2 critical). Broad dependency upgrades were outside this feature port;
  review those before production rollout.

## Reproduction

Run each Python component's `uv run python -m pytest tests -q` from that component
with its locked development dependencies. Run evaluation tests from repository
root because their fixtures use repository-relative resource paths:

```sh
uv run --project evals --extra offline --extra model --extra design python -m pytest evals/tests -q
uv run --project evals --extra design python -m banking_evals.design_safety --dataset evals/datasets/design_safety.json
cd app/frontend/banking-web
npm test
npm run lint
npm run build
```

Use the project's normal telemetry test configuration. Disabling the entire
OpenTelemetry SDK makes the dedicated BFF/Identity tracing tests fail by design;
they use in-memory test exporters and do not require a cloud exporter.
