"""Coordinator-to-specialist routing without a second conversation runtime."""

from collections.abc import Callable, Sequence
from typing import Any

from agent_framework import Agent, Message, Workflow

from app.adapters.checkpointed_handoff import CheckpointedHandoffBuilder


class AgentGateway:
    """Allow only the coordinator's three specialist handoffs.

    Keep participant names stable: native checkpoints refer to these identifiers.
    Resource authorization remains in the business services.
    """

    SPECIALISTS = ("AccountAgent", "TransactionHistoryAgent", "ServiceAgent")

    def build(
        self,
        coordinator: Agent,
        specialists: Sequence[Agent],
        termination_condition: Callable[[Sequence[Message]], bool],
        *,
        builder_factory: Callable[..., Any] = CheckpointedHandoffBuilder,
    ) -> Workflow:
        names = [agent.name for agent in specialists]
        if coordinator.name != "triage_agent" or sorted(names) != sorted(
            self.SPECIALISTS
        ):
            raise ValueError("AGENT_GATEWAY_INVALID_ROUTES")
        return (
            builder_factory(
                name="banking_assistant_handoff",
                description="Banking account, transaction and service support workflow.",
                participants=[coordinator, *specialists],
                termination_condition=termination_condition,
            )
            .with_start_agent(coordinator)
            .add_handoff(coordinator, list(specialists))
            .build()
        )
