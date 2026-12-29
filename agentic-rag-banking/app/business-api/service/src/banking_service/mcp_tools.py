from asyncio import to_thread

from fastmcp import FastMCP
from fastmcp.server.dependencies import CurrentHeaders
import logging

from banking_shared.internal_identity import get_customer_id
from banking_service.models.operation import ServiceOperationStatus
from banking_service.services.service_operations import (
    list_operations,
    request_operation,
)

logger = logging.getLogger(__name__)
mcp = FastMCP("Service MCP Server")


@mcp.tool(name="listServiceOperations", description="List service integration availability for the authenticated customer. Read-only; creates no requests.")
async def list_service_operations(headers: dict[str, str] = CurrentHeaders()) -> list[ServiceOperationStatus]:
    customer_id = await to_thread(get_customer_id, headers)
    return await to_thread(list_operations, customer_id)


@mcp.tool(name="requestStatement", description="Check availability of the STATEMENT_REQUEST integration for the authenticated customer. Read-only; reports unavailability until the bank integration is configured. Never collect personal details in chat or claim bank-side fulfillment.")
async def request_statement(headers: dict[str, str] = CurrentHeaders()) -> ServiceOperationStatus:
    customer_id = await to_thread(get_customer_id, headers)
    return await to_thread(request_operation, "STATEMENT_REQUEST", customer_id)


@mcp.tool(name="requestAddressChange", description="Check availability of the CHANGE_OF_ADDRESS integration for the authenticated customer. Read-only; reports unavailability until the bank integration is configured. Never collect personal details in chat or claim bank-side fulfillment.")
async def request_address_change(headers: dict[str, str] = CurrentHeaders()) -> ServiceOperationStatus:
    customer_id = await to_thread(get_customer_id, headers)
    return await to_thread(request_operation, "CHANGE_OF_ADDRESS", customer_id)


@mcp.tool(name="requestChequeBook", description="Check availability of the CHEQUE_BOOK_REQUEST integration for the authenticated customer. Read-only; reports unavailability until the bank integration is configured. Never collect personal details in chat or claim bank-side fulfillment.")
async def request_cheque_book(headers: dict[str, str] = CurrentHeaders()) -> ServiceOperationStatus:
    customer_id = await to_thread(get_customer_id, headers)
    return await to_thread(request_operation, "CHEQUE_BOOK_REQUEST", customer_id)


@mcp.tool(name="requestKycUpdate", description="Check availability of the KYC_UPDATE integration for the authenticated customer. Read-only; reports unavailability until the bank integration is configured. Never collect personal details in chat or claim bank-side fulfillment.")
async def request_kyc_update(headers: dict[str, str] = CurrentHeaders()) -> ServiceOperationStatus:
    customer_id = await to_thread(get_customer_id, headers)
    return await to_thread(request_operation, "KYC_UPDATE", customer_id)


