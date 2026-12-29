"""Authenticated discovery only. Private forms own consent and dispatch."""

import os
from banking_shared.service_operation_models import ServiceOperationStatus

OPERATIONS = (
    "STATEMENT_REQUEST",
    "CHANGE_OF_ADDRESS",
    "CHEQUE_BOOK_REQUEST",
    "KYC_UPDATE",
)
SERVICE_OPERATION_UNAVAILABLE = "SERVICE_OPERATION_UNAVAILABLE"

_NAMES = dict(
    zip(
        OPERATIONS,
        ("Statement request", "Change of address", "Cheque book request", "KYC update"),
    )
)


def list_operations(customer_id: str) -> list[ServiceOperationStatus]:
    if not customer_id.strip():
        raise ValueError("Authenticated customer is required")
    return [request_operation(operation, customer_id) for operation in OPERATIONS]


def request_operation(operation: str, customer_id: str) -> ServiceOperationStatus:
    if operation not in _NAMES:
        raise ValueError("Unknown service operation")
    if not customer_id.strip():
        raise ValueError("Authenticated customer is required")
    return ServiceOperationStatus(
        operation=operation,
        display_name=_NAMES[operation],
        availability=(
            "SECURE_FORM_REQUIRED"
            if os.getenv("BANK_BACKEND") == "http"
            and os.getenv("BANK_BASE_URL")
            and os.getenv("BANK_API_KEY")
            and os.getenv("ACTION_ENCRYPTION_KEY")
            and len(os.getenv("ACTION_FINGERPRINT_KEY", "")) >= 32
            else SERVICE_OPERATION_UNAVAILABLE
        ),
        guidance="Open /service-requests to review exact details and explicitly approve; never submit automatically. If the bank integration is unavailable the form cannot submit. Never claim submission, delivery or a bank-side change without a verified receipt. Never collect addresses, identity documents or credentials in chat.",
    )
