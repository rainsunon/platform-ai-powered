"""Customer-ownership helpers shared by the Account and Transaction services."""

import hashlib
import hmac
import json
from sqlmodel import Session, select
from banking_shared.product_types import CARD_PRODUCT_TYPES

from banking_shared.models import Product


def require_identifier(value: str, field_name: str) -> None:
    if not value or not value.strip():
        raise ValueError(f"{field_name} is empty or null")


def card_lookup_alias(customer_id: str, product_id: str) -> str:
    """Non-authorizing model-safe identifier; ownership is checked separately."""
    material = json.dumps([customer_id, product_id], separators=(",", ":"))
    return "cardref_" + hashlib.sha256(material.encode()).hexdigest()


def get_owned_product(
    session: Session,
    product_id: str,
    customer_id: str,
    product_types: tuple[str, ...] | None = None,
) -> Product:
    require_identifier(product_id, "AccountId")
    if product_id.startswith("cardref_"):
        # Aliases reveal no PAN. Resolve strictly inside the authenticated owner,
        # preserving type restrictions and rejecting stale/colliding identifiers.
        if product_types is not None and not set(product_types).intersection(
            CARD_PRODUCT_TYPES
        ):
            raise PermissionError(
                "Account does not belong to the authenticated customer"
            )
        cards = session.exec(
            select(Product).where(
                Product.customer_id == customer_id,
                Product.product_type.in_(
                    tuple(
                        t
                        for t in CARD_PRODUCT_TYPES
                        if product_types is None or t in product_types
                    )
                ),
            )
        ).all()
        matches = [
            p
            for p in cards
            if hmac.compare_digest(
                card_lookup_alias(customer_id, p.product_id), product_id
            )
        ]
        if len(matches) != 1:
            raise PermissionError(
                "Account does not belong to the authenticated customer"
            )
        return matches[0]
    statement = (
        select(Product)
        .where(Product.product_number == product_id)
        .where(Product.customer_id == customer_id)
    )
    if product_types is not None:
        statement = statement.where(Product.product_type.in_(product_types))
    products = session.exec(statement.limit(2)).all()
    if len(products) != 1:
        raise PermissionError("Account does not belong to the authenticated customer")
    return products[0]
