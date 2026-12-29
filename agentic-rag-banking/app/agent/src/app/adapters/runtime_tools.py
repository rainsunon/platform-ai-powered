"""Build direct MCP tools and experimental Foundry-only Toolbox tools."""

from __future__ import annotations

import os
from typing import Any

from agent_framework import MCPStreamableHTTPTool
from agent_framework.foundry import FoundryToolbox
from azure.ai.agentserver.core import get_request_context
from azure.core.credentials import TokenCredential
from azure.core.credentials_async import AsyncTokenCredential
from mcp import Client

from app.common.internal_identity import mcp_header_provider


ACCOUNT_TOOLS = (
    "getAccountsByUserName", "getAccountDetails", "getRegisteredBeneficiary",
    "getCreditCards", "discoverCardsBySuffix", "getCardDetails",
)
TRANSACTION_TOOLS = (
    "getTransactionsByRecipientName", "getCardTransactions", "getLastTransactions",
    "getTransactionRecognitionContext", "previewTransactionDispute",
    "reportTransactionDispute", "recoverTransactionDispute", "respondToDisputeApproval",
    "listSupportCases", "getSupportCase", "getSupportCaseTimeline", "requestStatement",
)
SERVICE_TOOLS = (
    "listServiceOperations", "requestStatement", "requestAddressChange",
    "requestChequeBook", "requestKycUpdate",
)


def build_mcp_tool(
    name: str,
    url: str,
    identity_secret: str,
    mcp_client: Client | None = None,
    *,
    allowed_tools: tuple[str, ...] | None = None,
) -> MCPStreamableHTTPTool:
    """Build a direct MCP tool, or wrap a caller-supplied session without dynamic headers."""
    # The SDK rejects dynamic header providers for caller-supplied MCP sessions.
    return MCPStreamableHTTPTool(
        name=name,
        url=url if mcp_client is None else None,
        mcp_client=mcp_client,
        allowed_tools=allowed_tools,
        load_prompts=False,
        header_provider=mcp_header_provider(identity_secret) if mcp_client is None else None,
    )


def _toolbox_header_provider(identity_secret: str):
    native_oauth = os.environ.get("MCP_IDENTITY_MODE", "hmac") == "oauth"
    identity_headers = None if native_oauth else mcp_header_provider(identity_secret)

    def header_provider(runtime_kwargs: dict[str, Any]) -> dict[str, str]:
        if identity_headers is None:
            # The platform's per-user OAuth connection supplies the MCP bearer;
            # no banking grant or signer is forwarded, and a platform caller is required.
            if not get_request_context().call_id:
                raise ValueError("Native OAuth Toolbox requires a platform request call ID")
            return {}
        # Azure owns Authorization on this hop. Forwarding this separate header
        # downstream is experimental; banking MCP authentication stays fail-closed.
        headers = identity_headers(runtime_kwargs)
        return {"x-banking-mcp-authorization": headers["Authorization"]}

    return header_provider


def _toolbox(
    service: str,
    names: tuple[str, ...],
    project_endpoint: str,
    credential: TokenCredential | AsyncTokenCredential,
    identity_secret: str,
) -> FoundryToolbox:
    # Each Toolbox lists only its own connection, so a user is asked to consent to
    # the connections of the Toolboxes an agent opens, not to every banking one.
    base = project_endpoint.rstrip("/")
    return FoundryToolbox(
        credential,
        url=f"{base}/toolboxes/{service}-tools/mcp?api-version=v1",
        name=f"{service} Toolbox",
        allowed_tools=[f"{service}___{name}" for name in names],
        header_provider=_toolbox_header_provider(identity_secret),
    )


def build_toolbox_tools(
    runtime: str,
    project_endpoint: str,
    credential: TokenCredential | AsyncTokenCredential,
    identity_secret: str,
) -> tuple[MCPStreamableHTTPTool, MCPStreamableHTTPTool]:
    """Build hosted Toolbox tools; local execution uses direct MCP instead."""
    if runtime != "foundry":
        raise ValueError("AGENT_RUNTIME must be foundry for Toolbox")
    if not project_endpoint.strip():
        raise ValueError("FOUNDRY_PROJECT_ENDPOINT is required for Toolbox")

    return (
        _toolbox("account", ACCOUNT_TOOLS, project_endpoint, credential, identity_secret),
        _toolbox("transaction", TRANSACTION_TOOLS, project_endpoint, credential, identity_secret),
    )


def build_service_toolbox_tool(
    project_endpoint: str,
    credential: TokenCredential | AsyncTokenCredential,
    identity_secret: str,
) -> MCPStreamableHTTPTool:
    """Build the optional hosted Service Toolbox; local execution uses direct MCP instead."""
    if not project_endpoint.strip():
        raise ValueError("FOUNDRY_PROJECT_ENDPOINT is required for the Service Toolbox")
    return _toolbox("service", SERVICE_TOOLS, project_endpoint, credential, identity_secret)
