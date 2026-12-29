"""FastAPI host retaining the browser BFF's Responses and continuation contracts."""

import asyncio
import json
from contextlib import asynccontextmanager
from typing import Annotated, Literal
from uuid import UUID, uuid4

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.types import Command
from openai import AsyncOpenAI
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, ConfigDict, Field
from redis.asyncio import Redis
from sqlalchemy import func, select
from sqlalchemy.engine import make_url

from app.common.internal_identity import BankingIdentityMiddleware, _verify_envelope
from app.runtime.cache import SemanticCache, digest
from app.runtime.database import create_engine, sessions
from app.runtime.graph import build_graph
from app.runtime.mcp import BankingTools
from app.runtime.models import Models
from app.runtime.mutations import MutationStore
from app.runtime.outreach import Decision, Draft, OutreachStore, Providers
from app.runtime.retrieval import Retrieval
from app.runtime.settings import RuntimeSettings
from banking_shared.privacy import mask_agent_text, redact_user_text
from banking_shared.http_limits import RequestBodyLimitMiddleware
from banking_shared.error_monitoring import scrub_event as sentry_scrub


class Actor(BaseModel):
    sub: str = Field(min_length=1)
    role: Literal["customer", "operator", "admin"]
    identity_version: int = Field(strict=True, ge=1)
    customer_id: str | None = None


async def staff(request: Request, authorization: Annotated[str | None, Header()] = None) -> Actor:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, detail={"code": "AUTH_REQUIRED"})
    s = request.app.state.settings
    try:
        response = await request.app.state.http.post(s.auth_users_endpoint+"/internal/introspect", json={"token": token}, headers={"Authorization": f"Bearer {s.auth_internal_secret.get_secret_value()}"})
        if response.status_code == 401:
            raise HTTPException(401, detail={"code": "AUTH_REQUIRED"})
        response.raise_for_status()
        actor = Actor.model_validate(response.json())
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, detail={"code": "IDENTITY_UNAVAILABLE"}) from None
    if actor.role not in {"operator", "admin"} or actor.customer_id is not None:
        raise HTTPException(403, detail={"code": "STAFF_REQUIRED"})
    return actor


class ResponseRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    input: str | list[dict]
    stream: bool = False
    previous_response_id: str | None = Field(default=None, max_length=200)
    agent_session_id: str | None = Field(default=None, max_length=200)


class DocumentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    customer_id: str = Field(min_length=1, max_length=64)
    source: str = Field(min_length=1, max_length=200)
    content: str = Field(min_length=1, max_length=20000)


class DraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    instructions: str = Field(min_length=1, max_length=5000)
    locale: Literal["en", "es", "pt"] = "en"


def parse_turn(payload: ResponseRequest) -> tuple[list[dict], dict | None]:
    if isinstance(payload.input, str):
        if not payload.input.strip() or len(payload.input) > 100000:
            raise HTTPException(400, detail={"code": "INVALID_REQUEST"})
        return [{"role": "user", "content": redact_user_text(payload.input)}], None
    if len(payload.input) != 1:
        raise HTTPException(400, detail={"code": "ONE_INPUT_PER_TURN"})
    item = payload.input[0]
    if item.get("type") == "mcp_approval_response":
        if set(item) - {"type", "approval_request_id", "approve"} or type(item.get("approve")) is not bool or not isinstance(item.get("approval_request_id"), str):
            raise HTTPException(400, detail={"code": "INVALID_APPROVAL"})
        return [], {"id": item["approval_request_id"], "approve": item["approve"]}
    if item.get("role") != "user":
        raise HTTPException(400, detail={"code": "USER_INPUT_REQUIRED"})
    content = item.get("content")
    if isinstance(content, list):
        if any(c.get("type") not in {"input_text", "text"} or not isinstance(c.get("text"), str) for c in content if isinstance(c, dict)) or not all(isinstance(c, dict) for c in content):
            raise HTTPException(400, detail={"code": "INVALID_CONTENT"})
        content = "\n".join(c["text"] for c in content)
    if not isinstance(content, str) or not content.strip() or len(content) > 100000:
        raise HTTPException(400, detail={"code": "INVALID_CONTENT"})
    return [{"role": "user", "content": redact_user_text(content)}], None



def create_app(settings: RuntimeSettings | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        s = settings or RuntimeSettings()
        app.state.settings = s
        engine = create_engine(s.database_url.get_secret_value())
        factory = sessions(engine)
        redis = Redis.from_url(s.redis_url.get_secret_value(), socket_timeout=2, socket_connect_timeout=2)
        http = httpx.AsyncClient(timeout=30, follow_redirects=False)
        openai = AsyncOpenAI(api_key=s.openai_api_key.get_secret_value(), timeout=30, max_retries=1)
        langfuse = None
        if s.langfuse_public_key and s.langfuse_secret_key:
            from langfuse import Langfuse
            langfuse = Langfuse(public_key=s.langfuse_public_key, secret_key=s.langfuse_secret_key.get_secret_value(), base_url=s.langfuse_base_url)
        if s.sentry_dsn:
            import sentry_sdk
            sentry_sdk.init(dsn=s.sentry_dsn, send_default_pii=False, include_local_variables=False, before_send=sentry_scrub)
        cache = SemanticCache(redis, s.cache_ttl_seconds, s.cache_similarity)
        models = Models(openai, s, cache, langfuse)
        url = make_url(s.database_url.get_secret_value()).set(drivername="postgresql")
        pool = AsyncConnectionPool(url.render_as_string(hide_password=False), open=False, max_size=10, kwargs={"autocommit": True, "prepare_threshold": 0, "options": "-c search_path=langgraph,public"})
        app.state.http, app.state.models = http, models
        app.state.retrieval = Retrieval(factory, models)
        app.state.outreach = OutreachStore(factory, s, Providers(http, s))
        app.state.mutations = MutationStore(factory)
        app.state.sessions = factory
        app.state.checkpointer = AsyncPostgresSaver(pool)
        try:
            await pool.open()
            yield
        finally:
            await pool.close()
            await openai.close()
            await http.aclose()
            await redis.aclose()
            await engine.dispose()
            if langfuse:
                await asyncio.to_thread(langfuse.flush)

    app = FastAPI(title="Banking LangGraph API", lifespan=lifespan)
    app.add_middleware(BankingIdentityMiddleware)
    app.add_middleware(RequestBodyLimitMiddleware)

    @app.get("/health")
    async def health() -> dict:
        return {"status": "ok", "runtime": "langgraph"}

    async def execute_response(payload: ResponseRequest, request: Request, identity: str | None) -> dict:
        s = request.app.state.settings
        try:
            principal = _verify_envelope(identity or "", s.internal_identity_secret.get_secret_value())
        except (ValueError, TypeError):
            raise HTTPException(401, detail={"code": "AUTH_REQUIRED"}) from None
        # Bind the verified principal to request-scoped MCP bearer creation.
        from app.common.internal_identity import _hosted_identity
        context_token = _hosted_identity.set((identity,))
        try:
            owner = digest([principal.sub, principal.customer_id, payload.agent_session_id])
            messages, decision = parse_turn(payload)
            previous_checkpoint = None
            if payload.previous_response_id:
                try:
                    thread, previous_checkpoint = payload.previous_response_id.split(":")
                    UUID(thread)
                    UUID(previous_checkpoint)
                except (ValueError, AttributeError):
                    raise HTTPException(400, detail={"code": "INVALID_CONTINUATION"}) from None
            else:
                thread = str(uuid4())
            config = {"configurable": {"thread_id": f"{owner}:{thread}"}, "recursion_limit": s.max_iterations*3+10}
            tools = BankingTools({"account": s.account_mcp_url, "transaction": s.transaction_mcp_url, "service": s.service_mcp_url}, s.internal_identity_secret.get_secret_value())
            graph = build_graph(request.app.state.models, tools, request.app.state.retrieval, principal.customer_id, principal.locale, owner, request.app.state.checkpointer, s.max_iterations, request.app.state.mutations)
            # Transaction-scoped PostgreSQL lock serializes each conversation across replicas.
            lock_id = int(digest(config["configurable"]["thread_id"])[:15], 16)
            async with request.app.state.sessions.begin() as session:
                if not await session.scalar(select(func.pg_try_advisory_xact_lock(lock_id))):
                    raise HTTPException(409, detail={"code": "TURN_IN_PROGRESS"})
                snapshot = await graph.aget_state(config)
                current = snapshot.config["configurable"].get("checkpoint_id") if snapshot.config else None
                if previous_checkpoint and current != previous_checkpoint:
                    raise HTTPException(409, detail={"code": "STALE_CONTINUATION"})
                if decision and (not snapshot.interrupts or snapshot.interrupts[0].value.get("id") != decision["id"]):
                    raise HTTPException(409, detail={"code": "APPROVAL_UNAVAILABLE"})
                if snapshot.interrupts and not decision:
                    raise HTTPException(409, detail={"code": "APPROVAL_REQUIRED"})
                previous_count = len(snapshot.values.get("messages", []))
                await graph.ainvoke(Command(resume=decision) if decision else {"messages": messages}, config)
                snapshot = await graph.aget_state(config)
                response_id = f"{thread}:{snapshot.config['configurable']['checkpoint_id']}"
                output = []
                # Preserve tool receipts used by the existing dispute widgets and task UI.
                history = snapshot.values.get("messages", [])
                calls = {call["id"]: call for msg in history for call in msg.get("tool_calls", [])}
                for message in history[previous_count:]:
                    if message.get("role") != "tool":
                        continue
                    call = calls.get(message["tool_call_id"], {})
                    data = json.loads(message["content"])
                    output.append({"type": "mcp_call", "id": message["tool_call_id"], "name": call.get("function", {}).get("name", "").partition("__")[2], "output": json.dumps(data.get("result", data)), "error": data.get("error") or None})
                if snapshot.interrupts:
                    pending = snapshot.interrupts[0].value
                    output.append({"type": "mcp_approval_request", **pending, "arguments": json.dumps(pending["arguments"])})
                else:
                    last = snapshot.values["messages"][-1]
                    output.append({"id": "msg_"+uuid4().hex, "type": "message", "role": "assistant", "status": "completed", "content": [{"type": "output_text", "text": mask_agent_text(last.get("content") or ""), "annotations": []}]})
                response = {"id": response_id, "object": "response", "status": "completed", "output": output}
        finally:
            _hosted_identity.reset(context_token)
        return response

    @app.post("/responses")
    async def responses(payload: ResponseRequest, request: Request, identity: Annotated[str | None, Header(alias="x-agent-user-id")] = None):
        try:
            _verify_envelope(identity or "", request.app.state.settings.internal_identity_secret.get_secret_value())
        except (ValueError, TypeError):
            raise HTTPException(401, detail={"code": "AUTH_REQUIRED"}) from None
        parse_turn(payload)
        if not payload.stream:
            try:
                return await execute_response(payload, request, identity)
            except HTTPException:
                raise
            except Exception:
                import sentry_sdk
                sentry_sdk.capture_message("BANKING_RUNTIME_UNAVAILABLE", level="error")
                raise HTTPException(503, detail={"code": "SERVICE_UNAVAILABLE"}) from None

        async def events():
            task = asyncio.create_task(execute_response(payload, request, identity))
            try:
                while not task.done():
                    done, _ = await asyncio.wait({task}, timeout=10)
                    if not done:
                        yield ": keep-alive\n\n"
                response = await task
            except Exception:
                import sentry_sdk
                sentry_sdk.capture_message("BANKING_RUNTIME_UNAVAILABLE", level="error")
                yield 'data: {"type":"error","code":"SERVICE_UNAVAILABLE","allow_retry":false}\n\n'
                return
            finally:
                if not task.done():
                    task.cancel()
                    await asyncio.gather(task, return_exceptions=True)
            output = response["output"]
            def event(value):
                return "data: "+json.dumps(value)+"\n\n"
            yield event({"type": "response.created", "response": {**response, "status": "in_progress", "output": []}})
            for index, item in enumerate(output):
                yield event({"type": "response.output_item.added", "output_index": index, "item": item})
                if item["type"] == "message":
                    text = item["content"][0]["text"]
                    yield event({"type": "response.output_text.delta", "item_id": item["id"], "output_index": index, "content_index": 0, "delta": text})
                    yield event({"type": "response.output_text.done", "item_id": item["id"], "output_index": index, "content_index": 0, "text": text})
                yield event({"type": "response.output_item.done", "output_index": index, "item": item})
            yield event({"type": "response.completed", "response": response})
        return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-store"})

    @app.post("/outreach/draft")
    async def draft_text(payload: DraftRequest, request: Request, actor: Annotated[Actor, Depends(staff)]) -> dict:
        message = await request.app.state.models.complete([
            {"role": "system", "content": f"Write an outreach draft in {payload.locale}. Never claim it was sent. Do not invent customer facts. This text requires human review."},
            {"role": "user", "content": redact_user_text(payload.instructions)},
        ], small=True, cache_scope=digest([actor.sub, actor.identity_version])+":draft")
        return {"body": mask_agent_text(message.get("content") or ""), "status": "DRAFT"}

    @app.get("/outreach")
    async def queue(request: Request, actor: Annotated[Actor, Depends(staff)], offset: Annotated[int, Query(ge=0)] = 0) -> list[dict]:
        return await request.app.state.outreach.list(offset)

    @app.post("/outreach")
    async def create_outreach(payload: Draft, request: Request, actor: Annotated[Actor, Depends(staff)]) -> dict:
        return await request.app.state.outreach.create(payload, actor.sub)

    @app.post("/outreach/{identifier}/decision")
    async def review(identifier: UUID, payload: Decision, request: Request, actor: Annotated[Actor, Depends(staff)]) -> dict:
        return await request.app.state.outreach.decide(str(identifier), payload, actor.sub)

    @app.post("/knowledge")
    async def add_document(payload: DocumentRequest, request: Request, actor: Annotated[Actor, Depends(staff)]) -> dict:
        if actor.role != "admin":
            raise HTTPException(403, detail={"code": "ADMIN_REQUIRED"})
        identifier = await request.app.state.retrieval.add(payload.customer_id, payload.source, payload.content)
        return {"id": identifier}

    return app
