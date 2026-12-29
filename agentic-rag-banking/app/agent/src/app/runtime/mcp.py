"""Request-scoped SSE clients with fixed specialist tool routes."""

import json
from contextlib import AsyncExitStack

from fastmcp import Client
from fastmcp.client.transports import SSETransport

from banking_shared.privacy import redact_user_text
from app.common.internal_identity import create_mcp_authorization

ALLOWLISTS = {
    "account": {"getAccountsByUserName", "getAccountDetails", "getRegisteredBeneficiary", "getCreditCards", "discoverCardsBySuffix", "getCardDetails"},
    "transaction": {"getTransactionsByRecipientName", "getCardTransactions", "getLastTransactions", "getTransactionRecognitionContext", "previewTransactionDispute", "reportTransactionDispute", "recoverTransactionDispute", "respondToDisputeApproval", "listSupportCases", "getSupportCase", "getSupportCaseTimeline", "requestStatement"},
    "service": {"listServiceOperations", "requestStatement", "requestAddressChange", "requestChequeBook", "requestKycUpdate"},
}
AGENT_SERVICES = {"account": ("account",), "transaction": ("account", "transaction"), "service": ("service",)}
MUTATIONS = {"reportTransactionDispute", "respondToDisputeApproval"}


class BankingTools:
    def __init__(self, endpoints: dict[str, str], secret: str) -> None:
        self.endpoints, self.secret = endpoints, secret

    async def schemas(self, specialist: str) -> list[dict]:
        schemas = []
        for service in AGENT_SERVICES.get(specialist, ()):
            async with Client(SSETransport(self.endpoints[service], headers={"Authorization": create_mcp_authorization(self.secret)})) as client:
                for tool in await client.list_tools():
                    if tool.name in ALLOWLISTS[service]:
                        schemas.append({"type": "function", "function": {
                            "name": f"{service}__{tool.name}", "description": tool.description or "",
                            "parameters": tool.inputSchema,
                        }})
        return schemas

    async def call(self, specialist: str, name: str, arguments: dict) -> dict:
        service, separator, raw = name.partition("__")
        if not separator or service not in AGENT_SERVICES.get(specialist, ()) or raw not in ALLOWLISTS.get(service, set()):
            raise PermissionError("Tool route denied")
        if len(json.dumps(arguments, allow_nan=False).encode()) > 65536:
            raise ValueError("Tool arguments exceed limit")
        # A new short-lived bearer is minted for every call; no user grants are shared.
        async with Client(SSETransport(self.endpoints[service], headers={"Authorization": create_mcp_authorization(self.secret)})) as client:
            result = await client.call_tool(raw, arguments, raise_on_error=False)
        data = result.structured_content
        if data is None:
            data = {"content": [item.model_dump(mode="json") for item in result.content]}
        return {"error": result.is_error, "result": json.loads(redact_user_text(json.dumps(data)))}
