"""Service operation catalog and MCP tool contracts."""

from __future__ import annotations

import asyncio
from unittest.mock import patch

import pytest
from fastmcp import Client

from banking_service import mcp_tools
from banking_service.services import service_operations


def test_catalog_covers_the_four_service_operations() -> None:
    operations = {status.operation for status in service_operations.list_operations("customer-1")}

    assert operations == {
        "STATEMENT_REQUEST", "CHANGE_OF_ADDRESS", "CHEQUE_BOOK_REQUEST", "KYC_UPDATE",
    }


def test_every_operation_reports_explicit_unavailability() -> None:
    for status in service_operations.list_operations("customer-1"):
        assert status.availability == "SERVICE_OPERATION_UNAVAILABLE"
        # Machine-readable codes use underscores and are never localized.
        assert "_" in status.availability
        assert status.display_name
        assert "never" in status.guidance or "Direct the customer" in status.guidance


@pytest.mark.parametrize(
    "operation", ["STATEMENT_REQUEST", "CHANGE_OF_ADDRESS", "CHEQUE_BOOK_REQUEST", "KYC_UPDATE"],
)
def test_request_operation_returns_the_requested_status(operation: str) -> None:
    status = service_operations.request_operation(operation, "customer-1")

    assert status.operation == operation
    assert status.availability == "SERVICE_OPERATION_UNAVAILABLE"


def test_unknown_operation_is_rejected() -> None:
    with pytest.raises(ValueError, match="Unknown service operation"):
        service_operations.request_operation("CREDIT_LIMIT_INCREASE", "customer-1")


@pytest.mark.parametrize(
    "tool_name", ["listServiceOperations", "requestStatement", "requestAddressChange",
                  "requestChequeBook", "requestKycUpdate"],
)
def test_mcp_tools_require_verified_customer_identity(tool_name: str) -> None:
    """A missing or invalid bearer is rejected before any catalog access."""

    async def call_tool() -> None:
        async with Client(mcp_tools.mcp) as client:
            return await client.call_tool(tool_name, {}, raise_on_error=False)

    result = asyncio.run(call_tool())
    assert result.is_error


@pytest.mark.parametrize(
    "tool_name,expected_operation", [
        ("requestStatement", "STATEMENT_REQUEST"),
        ("requestAddressChange", "CHANGE_OF_ADDRESS"),
        ("requestChequeBook", "CHEQUE_BOOK_REQUEST"),
        ("requestKycUpdate", "KYC_UPDATE"),
    ],
)
def test_request_tools_return_unavailable_without_mutation(
    monkeypatch: pytest.MonkeyPatch, tool_name: str, expected_operation: str,
) -> None:
    catalog_reads: list[str] = []

    def tracked_request_operation(operation: str, customer_id: str):
        catalog_reads.append((operation, customer_id))
        return service_operations.request_operation(operation, customer_id)

    monkeypatch.setattr(mcp_tools, "request_operation", tracked_request_operation)
    monkeypatch.setattr(mcp_tools, "get_customer_id", lambda headers: "customer-owned")

    async def call_tool() -> None:
        async with Client(mcp_tools.mcp) as client:
            return await client.call_tool(tool_name, {})

    result = asyncio.run(call_tool())
    assert not result.is_error
    status = result.structured_content
    assert status["operation"] == expected_operation
    assert status["availability"] == "SERVICE_OPERATION_UNAVAILABLE"
    assert catalog_reads == [(expected_operation, "customer-owned")]


def test_list_tool_returns_the_catalog(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(mcp_tools, "get_customer_id", lambda headers: "customer-owned")

    async def call_tool() -> None:
        async with Client(mcp_tools.mcp) as client:
            return await client.call_tool("listServiceOperations", {})

    result = asyncio.run(call_tool())
    assert not result.is_error
    statuses = result.structured_content["result"]
    assert {status["operation"] for status in statuses} == {
        "STATEMENT_REQUEST", "CHANGE_OF_ADDRESS", "CHEQUE_BOOK_REQUEST", "KYC_UPDATE",
    }
