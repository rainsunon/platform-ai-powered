"""Central specialist-to-MCP routing over existing authenticated transports."""

from typing import Literal

from agent_framework import MCPStreamableHTTPTool
from mcp import Client

from app.adapters.runtime_tools import (
    ACCOUNT_TOOLS,
    SERVICE_TOOLS,
    TRANSACTION_TOOLS,
    build_mcp_tool,
)

Service = Literal["account", "transaction", "service"]
TOOL_ALLOWLISTS = {
    "account": ACCOUNT_TOOLS,
    "transaction": TRANSACTION_TOOLS,
    "service": SERVICE_TOOLS,
}
AGENT_SERVICES = {
    "triage_agent": (),
    "AccountAgent": ("account",),
    "TransactionHistoryAgent": ("account", "transaction"),
    "ServiceAgent": ("service",),
}


class MCPGateway:
    """Request-scoped tools; no customer sessions or grants are cached globally."""

    def __init__(
        self,
        identity_secret: str,
        endpoints: dict[str, str | None],
        *,
        tools: dict[str, MCPStreamableHTTPTool] | None = None,
        sessions: dict[str, Client] | None = None,
    ) -> None:
        self._secret = identity_secret
        self._endpoints = dict(endpoints)
        self._tools = dict(tools or {})
        self._sessions = dict(sessions or {})
        if (
            set(self._endpoints) | set(self._tools) | set(self._sessions)
        ) - TOOL_ALLOWLISTS.keys():
            raise ValueError("MCP_GATEWAY_UNKNOWN_SERVICE")

    def tool_for(self, agent: str, service: Service) -> MCPStreamableHTTPTool | None:
        if agent not in AGENT_SERVICES or service not in AGENT_SERVICES[agent]:
            raise ValueError("MCP_GATEWAY_ROUTE_DENIED")
        if service not in self._tools:
            endpoint = self._endpoints.get(service)
            session = self._sessions.get(service)
            if not endpoint and session is None:
                if service == "service":
                    return None
                raise ValueError("MCP_GATEWAY_ENDPOINT_REQUIRED")
            self._tools[service] = build_mcp_tool(
                f"{service.title()} MCP server client",
                endpoint or "",
                self._secret,
                session,
                allowed_tools=TOOL_ALLOWLISTS[service],
            )
        return self._tools[service]
