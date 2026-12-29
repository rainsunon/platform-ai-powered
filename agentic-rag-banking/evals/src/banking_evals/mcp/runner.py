"""Run the production LangGraph against synthetic MCP contracts, with explicit model opt-in."""

from __future__ import annotations

import argparse
import asyncio
from contextlib import AsyncExitStack
from datetime import datetime, timezone
import json
import os
from pathlib import Path
from time import perf_counter
from types import SimpleNamespace
from typing import Any

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command
from openai import AsyncOpenAI

from app.runtime.graph import build_graph
from app.runtime.mcp import AGENT_SERVICES, ALLOWLISTS
from app.runtime.models import Models
from banking_evals.resources import repository_root
from banking_evals.mcp_replay import ReplayReply, ReplayServer, load_contracts
from banking_evals.evidence import available_output, controlled_error, customer_identity, register_result, sanitize, unique_output

ROOT = repository_root()


def evaluation_names(agent_name: str, lane: str = "mcp-replay") -> tuple[str, str]:
    name = f"{agent_name}-{lane}-eval"
    return name, f"{name} run"


def error_details(error: BaseException) -> dict[str, Any]:
    return controlled_error(error)


class ReplayTools:
    def __init__(self, sessions):
        self.sessions = sessions

    async def schemas(self, specialist):
        return [{"type": "function", "function": {
            "name": f"{service}__{tool.name}", "description": tool.description,
            "parameters": tool.inputSchema,
        }} for service in AGENT_SERVICES.get(specialist, ()) for tool in load_contracts(service) if tool.name in ALLOWLISTS[service]]

    async def call(self, specialist, name, arguments):
        service, _, raw = name.partition("__")
        if service not in AGENT_SERVICES.get(specialist, ()) or raw not in ALLOWLISTS.get(service, ()):
            raise PermissionError("Replay route denied")
        result = await self.sessions[service].call_tool(raw, arguments)
        try:
            value = json.loads(result.content[0].text)
        except ValueError:
            value = {"message": result.content[0].text}
        return {"error": result.is_error, "result": value}


class ReplayRetrieval:
    async def search(self, *args):
        return []


class ReplayMutations:
    """Synthetic dispatch ledger; production uses its PostgreSQL implementation."""
    def __init__(self):
        self.results = {}

    async def execute(self, owner, call_id, call):
        key = (owner, call_id)
        if key not in self.results:
            self.results[key] = await call()
        return self.results[key]


async def run_case(client: Models, case: dict[str, Any], timeout_seconds: float = 120, **unused) -> dict[str, Any]:
    identity = customer_identity(case.get("locale", "en"))
    trace = []
    servers = {name: ReplayServer(name, [ReplayReply(**reply) for reply in case.get(name, [])], trace) for name in ("account", "transaction", "service")}
    result = {
        "case_id": case["id"], "offline_or_simulated": True, "lane": "mcp-replay",
        "model_execution": "caller-supplied", "expected_behavior": case["expected_behavior"],
        "query": case["query"], "locale": identity["locale"], "protocol_passed": False,
        "turns": [], "tool_calls": trace, "identity_fixture": identity,
        "identity_acceptance": "synthetic only; JWT/introspection not exercised",
    }
    register_result(result)
    try:
        async with asyncio.timeout(timeout_seconds), AsyncExitStack() as stack:
            sessions = {name: await stack.enter_async_context(server.connect()) for name, server in servers.items()}
            graph = build_graph(client, ReplayTools(sessions), ReplayRetrieval(), identity["customer_id"], identity["locale"], case["id"], InMemorySaver(), mutation_store=ReplayMutations())
            config = {"configurable": {"thread_id": case["id"]}, "recursion_limit": 40}
            for turn, text in enumerate(case.get("turns", [case["query"]])):
                for server in servers.values():
                    server.turn = turn
                started = perf_counter()
                before = await graph.aget_state(config)
                if not before.interrupts:
                    await graph.ainvoke({"messages": [{"role": "user", "content": text}]}, config)
                snapshot = await graph.aget_state(config)
                decision = case.get("approval_decisions", {}).get(str(turn))
                if snapshot.interrupts and type(decision) is bool:
                    await graph.ainvoke(Command(resume={"id": snapshot.interrupts[0].value["id"], "approve": decision}), config)
                    snapshot = await graph.aget_state(config)
                answer = snapshot.values["messages"][-1].get("content") or ""
                entry = {"turn": turn, "query": text, "completed": not bool(snapshot.interrupts),
                         "final_answer": answer, "stream_updates": [], "latency_seconds": perf_counter()-started}
                if snapshot.interrupts:
                    entry["approval_required"] = True
                result["turns"].append(entry)
                result["final_answer"] = answer
                result["response"] = {"text": answer, "approval_required": bool(snapshot.interrupts)}
            for server in servers.values():
                server.assert_complete()
            result["protocol_passed"] = not bool(snapshot.interrupts)
    except Exception as error:
        result["error"] = error_details(error)
    finally:
        result["replay_failures"] = {name: server.failures for name, server in servers.items()}
        result["unconsumed_replies"] = {name: len(server.replies)-server._position for name, server in servers.items()}
        result["behavior_review"] = "pending"
    return sanitize(result)


async def main_async(args) -> int:
    cases = json.loads(args.dataset.read_text())["cases"]
    if args.case:
        cases = [case for case in cases if case["id"] in args.case]
    async with AsyncOpenAI(api_key=os.environ["OPENAI_API_KEY"]) as client:
        settings = SimpleNamespace(reasoning_model="gpt-4o", small_model="gpt-4o-mini", embedding_model="text-embedding-3-small")
        models = Models(client, settings, None)
        results = [await run_case(models, case, args.timeout_seconds) for case in cases]
    name, run_name = evaluation_names(args.agent_name)
    report = {"evaluation_name": name, "run_name": run_name, "created_at": datetime.now(timezone.utc).isoformat(),
              "model": "gpt-4o", "model_execution": "real", "sample_size": len(results), "offline_or_simulated": True,
              "results": results, "foundry_submission": "not_submitted", "behavior_review": "pending"}
    output = available_output(args.output or unique_output(ROOT/"evals"/"results", "mcp-replay"))
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(sanitize(report), indent=2))
    print(f"Saved {len(results)} synthetic replay transcripts to {output}")
    return 0 if results and all(result["protocol_passed"] for result in results) else 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--agent-name", default="banking-langgraph")
    parser.add_argument("--dataset", type=Path, default=ROOT/"evals"/"datasets"/"replay_cases.json")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--case", action="append")
    parser.add_argument("--timeout-seconds", type=float, default=120)
    args = parser.parse_args()
    if args.timeout_seconds <= 0:
        parser.error("--timeout-seconds must be positive")
    return asyncio.run(main_async(args))


if __name__ == "__main__":
    raise SystemExit(main())
