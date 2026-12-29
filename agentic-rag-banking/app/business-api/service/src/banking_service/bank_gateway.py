"""Configured bank adapter; uncertain network outcomes are never replayed."""

import asyncio
import re
from typing import Any
import httpx
from banking_shared.database import create_session
from banking_shared.ownership import get_owned_product
from banking_shared.product_types import ACCOUNT_PRODUCT_TYPES
from banking_shared.privacy import redact_user_text
from banking_service.action_config import get_settings


class BankUnavailable(Exception):
    pass


class BankRejected(Exception):
    pass


class BankUncertain(Exception):
    pass


class BankGateway:
    async def authorize(
        self, operation: str, customer_id: str, parameters: dict[str, Any]
    ) -> None:
        if not customer_id:
            raise PermissionError("ACCESS_DENIED")
        if operation in {"request_statement", "request_cheque_book"}:

            def owned():
                with create_session() as session:
                    get_owned_product(
                        session,
                        parameters["product_number"],
                        customer_id,
                        ACCOUNT_PRODUCT_TYPES,
                    )

            await asyncio.to_thread(owned)

    async def execute(
        self,
        operation: str,
        customer_id: str,
        parameters: dict[str, Any],
        idempotency_key: str,
    ) -> dict[str, Any]:
        await self.authorize(operation, customer_id, parameters)
        settings = get_settings()
        if (
            settings.bank_backend != "http"
            or not settings.bank_base_url
            or not settings.bank_api_key
        ):
            raise BankUnavailable("BANK_UNAVAILABLE")
        result = await self._post(
            "/v1/banking/actions", operation, customer_id, parameters, idempotency_key
        )
        if (
            not isinstance(result, dict)
            or result.get("status") not in {"completed", "accepted"}
            or not isinstance(result.get("reference"), str)
            or not result["reference"].strip()
            or not re.fullmatch(r"[A-Za-z0-9_-]{1,200}", result["reference"])
            or redact_user_text(result["reference"]) != result["reference"]
        ):
            raise BankUncertain("BANK_RECEIPT_UNVERIFIED")
        return {
            "status": result["status"],
            "reference": result["reference"],
            "data_source": "BANK_ADAPTER",
        }

    async def _post(
        self,
        path: str,
        operation: str,
        customer_id: str,
        parameters: dict[str, Any],
        idempotency_key: str | None = None,
    ) -> Any:
        settings = get_settings()
        headers = {"Authorization": "Bearer " + settings.bank_api_key}
        if idempotency_key:
            headers["Idempotency-Key"] = idempotency_key
        try:
            async with httpx.AsyncClient(
                timeout=settings.bank_timeout_s, follow_redirects=False
            ) as client:
                response = await client.post(
                    settings.bank_base_url.rstrip("/") + path,
                    headers=headers,
                    json={
                        "operation": operation,
                        "customer_id": customer_id,
                        "parameters": parameters,
                    },
                )
            if response.status_code in {400, 401, 403, 404, 422}:
                raise BankRejected("BANK_REJECTED")
            if not response.is_success or len(response.content) > 1_000_000:
                raise BankUncertain("BANK_RESPONSE_UNCERTAIN")
            return response.json()
        except (httpx.HTTPError, ValueError):
            if idempotency_key:
                raise BankUncertain("BANK_RESULT_UNCERTAIN") from None
            raise BankUnavailable("BANK_UNAVAILABLE") from None


_gateway = BankGateway()


def get_gateway() -> BankGateway:
    return _gateway
