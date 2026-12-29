"""Guardrail layer for the agentic banking pipeline.

Contains the PII redaction engine and the output-mask middleware described in
the new architecture: user text is redacted before it enters the workflow, and
agent-generated text is masked again as a second, code-enforced layer.
"""
