# ADR 0014: Private execution observations, cost estimates and session memory

- Status: Accepted
- Date: 2026-12-27

## Context

The user requested guardrails, PII redaction, AI cost tracking, Agent memory and
observations of prompts, agent/tool calls and CPU/memory/disk utilization on the
v2 gateway implementation. Existing source already filters PII and uses native
checkpoints, consent middleware, resource ownership and optional OpenTelemetry.

## Decision

Extend existing boundaries with deterministic direct-extraction/tool-route gates,
redaction counters and metadata-only agent/model/tool observations. Keep native
consent outermost and preserve service authorization. Fingerprint static prompt
templates; never export prompt bodies, tool payloads or raw exception messages.

Use reported provider token counts and explicitly configured versioned prices for
AI cost estimates. Unknown usage/pricing remains unknown. Keep usage estimates
separate from gateway admission allocations. Offer optional local monthly metadata
aggregates with no customer content; these are single-host counters, not billing
records or a global distributed spending service.

Keep bounded, redacted per-agent memory in existing native session/checkpoint state,
bound to verified owner and session, with idle expiry. Avoid duplicating native
full conversation history. Historical notes never establish authorization, consent,
current financial facts or permission to replay writes. Do not introduce cross-chat
or cross-customer durable memory or another transcript database.

Register shared process/visible-host resource metrics with existing OTel providers.
Ship an importable Azure Monitor workbook and workspace queries without deploying
cloud resources or introducing a public monitoring endpoint.

## Consequences

The Agent and Shared telemetry dependencies retain existing pinned package versions.
Operational memory retention inherits native checkpoint deployment controls; idle
expiry is not physical checkpoint erasure. Redaction remains heuristic. Resource
metrics describe the process and visible host, not container quotas. Real exporter
acceptance, global accounting and provider invoice reconciliation require separate
runtime evidence. See [feature operations](../observability-memory-safety.md).
