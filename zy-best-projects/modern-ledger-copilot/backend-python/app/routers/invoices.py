"""Invoice endpoints (Java InvoiceController parity)."""

import random
import uuid
from datetime import date, timedelta

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..deps import DbSession, Principal, client_scope, require_roles
from ..models import Invoice, InvoiceStatus, Role
from ..schemas import (
    InvoiceCreate,
    InvoiceResponse,
    InvoiceStatusRequest,
    InvoiceUpdate,
)

router = APIRouter(prefix="/api/v1/invoices", tags=["Invoice Management"])

WRITE_GUARD = require_roles(Role.ADMIN, Role.MEMBER)


def _to_response(inv: Invoice) -> InvoiceResponse:
    return InvoiceResponse(
        id=inv.id,
        invoiceNumber=inv.invoice_number,
        clientId=inv.client_id,
        clientName=inv.client_name,
        clientEmail=inv.client_email,
        issueDate=inv.issue_date,
        dueDate=inv.due_date,
        subtotal=inv.subtotal,
        taxTotal=inv.tax_total,
        totalAmount=inv.total_amount,
        currency=inv.currency,
        status=inv.status,
        items=inv.items or [],
        payload=inv.payload,
    )


async def _get_invoice(session, invoice_id: uuid.UUID) -> Invoice:
    inv = await session.get(Invoice, invoice_id)
    if inv is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Invoice not found: {invoice_id}",
        )
    return inv


def _assert_scope(inv: Invoice, scope: uuid.UUID | None) -> None:
    if scope is not None and inv.client_id != scope:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Invoice not found in client scope: {inv.id}",
        )


async def _generate_number(session, prefix: str = "") -> str:
    year = date.today().year
    while True:
        candidate = f"INV-{year}-{prefix}{random.randint(100, 999)}"
        exists = (
            await session.execute(
                select(Invoice).where(Invoice.invoice_number == candidate)
            )
        ).scalar_one_or_none()
        if exists is None:
            return candidate


@router.get("", response_model=list[InvoiceResponse])
async def list_invoices(session: DbSession, principal: Principal) -> list[InvoiceResponse]:
    stmt = select(Invoice).order_by(Invoice.issue_date.desc())
    scope = client_scope(principal)
    if scope is not None:
        stmt = stmt.where(Invoice.client_id == scope)
    return [_to_response(inv) for inv in (await session.execute(stmt)).scalars()]


@router.get("/{invoice_id}", response_model=InvoiceResponse)
async def get_invoice(invoice_id: uuid.UUID, session: DbSession, principal: Principal):
    inv = await _get_invoice(session, invoice_id)
    _assert_scope(inv, client_scope(principal))
    return _to_response(inv)


@router.post("", response_model=InvoiceResponse, status_code=status.HTTP_201_CREATED,
             dependencies=[WRITE_GUARD])
async def create_invoice(body: InvoiceCreate, session: DbSession) -> InvoiceResponse:
    invoice_number = body.invoiceNumber or await _generate_number(session)
    inv = Invoice(
        invoice_number=invoice_number,
        client_id=body.clientId,
        client_name=body.clientName,
        client_email=body.clientEmail,
        issue_date=body.issueDate or date.today(),
        due_date=body.dueDate or (date.today() + timedelta(days=30)),
        subtotal=body.subtotal,
        tax_total=body.taxTotal,
        total_amount=body.totalAmount,
        currency=body.currency.upper(),
        status=body.status.value,
        items=[item.model_dump(mode="json") for item in body.items],
        payload=body.payload,
    )
    session.add(inv)
    await session.commit()
    await session.refresh(inv)
    return _to_response(inv)


@router.put("/{invoice_id}", response_model=InvoiceResponse,
            dependencies=[WRITE_GUARD])
async def update_invoice(
    invoice_id: uuid.UUID, body: InvoiceUpdate, session: DbSession
):
    inv = await _get_invoice(session, invoice_id)
    if body.clientName is not None:
        inv.client_name = body.clientName
    if body.clientEmail is not None:
        inv.client_email = body.clientEmail
    if body.issueDate is not None:
        inv.issue_date = body.issueDate
    if body.dueDate is not None:
        inv.due_date = body.dueDate
    if body.subtotal is not None:
        inv.subtotal = body.subtotal
    if body.taxTotal is not None:
        inv.tax_total = body.taxTotal
    if body.totalAmount is not None:
        inv.total_amount = body.totalAmount
    if body.currency is not None:
        inv.currency = body.currency.upper()
    if body.items is not None:
        inv.items = [item.model_dump(mode="json") for item in body.items]
    if body.payload is not None:
        inv.payload = body.payload
    await session.commit()
    await session.refresh(inv)
    return _to_response(inv)


@router.delete("/{invoice_id}", status_code=status.HTTP_204_NO_CONTENT,
               dependencies=[require_roles(Role.ADMIN)])
async def delete_invoice(invoice_id: uuid.UUID, session: DbSession) -> None:
    inv = await _get_invoice(session, invoice_id)
    await session.delete(inv)
    await session.commit()


@router.patch("/{invoice_id}/status", response_model=InvoiceResponse,
              dependencies=[WRITE_GUARD])
async def change_status(
    invoice_id: uuid.UUID, body: InvoiceStatusRequest, session: DbSession
):
    inv = await _get_invoice(session, invoice_id)
    inv.status = body.status.value
    await session.commit()
    await session.refresh(inv)
    return _to_response(inv)


@router.post("/{invoice_id}/pay", response_model=InvoiceResponse,
             dependencies=[WRITE_GUARD])
async def pay_invoice(invoice_id: uuid.UUID, session: DbSession):
    inv = await _get_invoice(session, invoice_id)
    if inv.status == InvoiceStatus.PAID.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invoice already paid: {inv.invoice_number}",
        )
    inv.status = InvoiceStatus.PAID.value
    await session.commit()
    await session.refresh(inv)
    return _to_response(inv)


@router.post("/{invoice_id}/duplicate", response_model=InvoiceResponse,
             status_code=status.HTTP_201_CREATED,
             dependencies=[WRITE_GUARD])
async def duplicate_invoice(invoice_id: uuid.UUID, session: DbSession):
    source = await _get_invoice(session, invoice_id)
    inv = Invoice(
        invoice_number=await _generate_number(session, prefix="D"),
        client_id=source.client_id,
        client_name=source.client_name,
        client_email=source.client_email,
        issue_date=date.today(),
        due_date=date.today() + timedelta(days=30),
        subtotal=source.subtotal,
        tax_total=source.tax_total,
        total_amount=source.total_amount,
        currency=source.currency,
        status=InvoiceStatus.DRAFT.value,
        items=source.items,
        payload=source.payload,
    )
    session.add(inv)
    await session.commit()
    await session.refresh(inv)
    return _to_response(inv)
