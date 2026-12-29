"""Exact action payloads. No customer identity or arbitrary tool/URL fields."""

from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Statement(StrictModel):
    product_number: str = Field(min_length=1, max_length=100)
    month: str = Field(pattern=r"^\d{4}-(?:0[1-9]|1[0-2])$")


class AddressChange(StrictModel):
    street: str = Field(min_length=3, max_length=200)
    city: str = Field(min_length=1, max_length=100)
    postal_code: str = Field(min_length=2, max_length=20)
    country: str = Field(pattern=r"^[A-Z]{2}$")


class ChequeBook(StrictModel):
    product_number: str = Field(min_length=1, max_length=100)
    quantity: Literal[25, 50] = 25


class KycUpdate(StrictModel):
    # This is a bank-hosted secure verification reference, never a document or ID number.
    verification_reference: str = Field(
        min_length=8, max_length=200, pattern=r"^[A-Za-z0-9_-]+$"
    )


Operation = Literal[
    "request_statement", "change_address", "request_cheque_book", "update_kyc"
]
PAYLOADS = {
    "request_statement": Statement,
    "change_address": AddressChange,
    "request_cheque_book": ChequeBook,
    "update_kyc": KycUpdate,
}


class ActionPreview(StrictModel):
    operation: Operation
    parameters: dict[str, Any]
    idempotency_key: UUID

    @model_validator(mode="after")
    def exact_payload(self) -> "ActionPreview":
        self.parameters = (
            PAYLOADS[self.operation]
            .model_validate(self.parameters)
            .model_dump(mode="json")
        )
        return self


class ActionDecision(StrictModel):
    approve: bool = Field(strict=True)
