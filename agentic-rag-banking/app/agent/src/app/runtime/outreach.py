"""Encrypted immutable drafts, versioned human review, and single provider dispatch."""

import json
from datetime import datetime, timezone
from typing import Literal
from uuid import UUID, uuid4

import httpx
from cryptography.fernet import Fernet
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from sqlalchemy import insert, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert

from banking_shared.ai_tables import outreach, outreach_events
from app.runtime.settings import RuntimeSettings


class Draft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str = Field(min_length=1, max_length=64)
    channel: Literal["email", "whatsapp"]
    recipient: str = Field(min_length=3, max_length=254)
    subject: str = Field(default="", max_length=200)
    body: str = Field(min_length=1, max_length=20000)
    template_name: str | None = Field(default=None, pattern=r"^[a-z0-9_]{1,100}$")
    template_language: str = Field(default="en_US", pattern=r"^[a-z]{2}(?:_[A-Z]{2})?$")
    idempotency_key: UUID

    @field_validator("subject", "recipient")
    @classmethod
    def no_header_injection(cls, value: str) -> str:
        if "\r" in value or "\n" in value:
            raise ValueError("Newlines are not permitted")
        return value.strip()

    @model_validator(mode="after")
    def destination(self):
        import re
        if self.channel == "email" and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", self.recipient):
            raise ValueError("Email address is invalid")
        if self.channel == "whatsapp" and (not re.fullmatch(r"\+?[1-9][0-9]{7,14}", self.recipient) or not self.template_name):
            raise ValueError("WhatsApp requires an E.164 number and approved template")
        return self


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid")
    approve: bool = Field(strict=True)
    version: int = Field(strict=True, ge=1)


class Providers:
    def __init__(self, http: httpx.AsyncClient, settings: RuntimeSettings) -> None:
        self.http, self.settings = http, settings

    def available(self, channel: str) -> bool:
        s = self.settings
        return bool(s.sendgrid_api_key and s.sendgrid_from_email) if channel == "email" else bool(s.meta_access_token and s.meta_phone_number_id)

    async def send(self, draft: Draft) -> str:
        s = self.settings
        if draft.channel == "email":
            response = await self.http.post("https://api.sendgrid.com/v3/mail/send", headers={
                "Authorization": f"Bearer {s.sendgrid_api_key.get_secret_value()}",
            }, json={
                "personalizations": [{"to": [{"email": draft.recipient}]}],
                "from": {"email": s.sendgrid_from_email}, "subject": draft.subject,
                "content": [{"type": "text/plain", "value": draft.body}],
            })
            response.raise_for_status()
            reference = response.headers.get("x-message-id")
        else:
            response = await self.http.post(f"https://graph.facebook.com/{s.meta_graph_version}/{s.meta_phone_number_id}/messages", headers={
                "Authorization": f"Bearer {s.meta_access_token.get_secret_value()}",
            }, json={
                "messaging_product": "whatsapp", "to": draft.recipient.lstrip("+"),
                "type": "template", "template": {
                    "name": draft.template_name, "language": {"code": draft.template_language},
                    "components": [{"type": "body", "parameters": [{"type": "text", "text": draft.body}]}],
                },
            })
            response.raise_for_status()
            reference = response.json()["messages"][0]["id"]
        if not isinstance(reference, str) or not reference or len(reference) > 200:
            raise ValueError("Provider receipt unavailable")
        return reference


class OutreachStore:
    def __init__(self, sessions, settings: RuntimeSettings, providers: Providers) -> None:
        self.sessions, self.providers = sessions, providers
        self.cipher = Fernet(settings.outreach_encryption_key.get_secret_value().encode()) if settings.outreach_encryption_key else None

    def require_cipher(self) -> Fernet:
        if self.cipher is None:
            raise HTTPException(503, detail={"code": "OUTREACH_NOT_CONFIGURED"})
        return self.cipher

    def public(self, row) -> dict:
        payload = json.loads(self.require_cipher().decrypt(row["encrypted_payload"].encode()))
        return {key: value for key, value in dict(row).items() if key != "encrypted_payload"} | {"draft": payload}

    async def create(self, draft: Draft, actor: str) -> dict:
        from banking_shared.models import Customer
        cipher = self.require_cipher()
        payload = draft.model_dump(mode="json")
        now = datetime.now(timezone.utc)
        async with self.sessions.begin() as session:
            if not await session.scalar(select(Customer.customer_id).where(Customer.customer_id == draft.customer_id)):
                raise HTTPException(404, detail={"code": "CUSTOMER_UNAVAILABLE"})
            identifier = str(uuid4())
            created = await session.scalar(pg_insert(outreach).values(
                id=identifier, customer_id=draft.customer_id, created_by=actor,
                channel=draft.channel, encrypted_payload=cipher.encrypt(json.dumps(payload).encode()).decode(),
                status="PENDING", version=1, idempotency_key=str(draft.idempotency_key), created_at=now,
            ).on_conflict_do_nothing().returning(outreach.c.id))
            row = (await session.execute(select(outreach).where(outreach.c.created_by == actor, outreach.c.idempotency_key == str(draft.idempotency_key)))).mappings().one()
            if self.public(row)["draft"] != payload:
                raise HTTPException(409, detail={"code": "IDEMPOTENCY_CONFLICT"})
            if created:
                await self.event(session, identifier, "PENDING", actor, 1)
        return self.public(row)

    async def event(self, session, identifier: str, status: str, actor: str, version: int) -> None:
        await session.execute(insert(outreach_events).values(
            id=str(uuid4()), approval_id=identifier, status=status, actor=actor,
            version=version, created_at=datetime.now(timezone.utc),
        ))

    async def list(self, offset: int = 0) -> list[dict]:
        async with self.sessions() as session:
            rows = (await session.execute(select(outreach).order_by(outreach.c.created_at.desc()).offset(offset).limit(50))).mappings()
            return [self.public(row) for row in rows]

    async def decide(self, identifier: str, decision: Decision, actor: str) -> dict:
        async with self.sessions.begin() as session:
            row = (await session.execute(select(outreach).where(outreach.c.id == identifier).with_for_update())).mappings().first()
            if row is None:
                raise HTTPException(404, detail={"code": "APPROVAL_UNAVAILABLE"})
            if row["created_by"] == actor:
                raise HTTPException(403, detail={"code": "INDEPENDENT_REVIEW_REQUIRED"})
            if row["status"] != "PENDING" or row["version"] != decision.version:
                raise HTTPException(409, detail={"code": "APPROVAL_CONFLICT"})
            if decision.approve and not self.providers.available(row["channel"]):
                raise HTTPException(503, detail={"code": "PROVIDER_NOT_CONFIGURED"})
            draft = Draft.model_validate(self.public(row)["draft"])
            status = "SENDING" if decision.approve else "REJECTED"
            await session.execute(update(outreach).where(outreach.c.id == identifier).values(
                status=status, version=decision.version+1, reviewed_by=actor, reviewed_at=datetime.now(timezone.utc),
            ))
            await self.event(session, identifier, status, actor, decision.version+1)
        # Commit the claim before external I/O. A crash leaves SENDING, never retryable.
        reference = None
        if decision.approve:
            try:
                reference = await self.providers.send(draft)
                status = "SENT"
            except httpx.HTTPStatusError as error:
                status = "FAILED" if 400 <= error.response.status_code < 500 else "UNCERTAIN"
            except Exception:
                status = "UNCERTAIN"
            async with self.sessions.begin() as session:
                await session.execute(update(outreach).where(outreach.c.id == identifier, outreach.c.status == "SENDING").values(
                    status=status, version=decision.version+2, provider_reference=reference,
                ))
                await self.event(session, identifier, status, actor, decision.version+2)
        async with self.sessions() as session:
            result = (await session.execute(select(outreach).where(outreach.c.id == identifier))).mappings().one()
        return self.public(result)
