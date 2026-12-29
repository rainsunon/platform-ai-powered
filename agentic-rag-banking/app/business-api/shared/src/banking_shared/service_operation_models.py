from __future__ import annotations

from pydantic import BaseModel, Field


class ServiceOperationStatus(BaseModel):
    """Availability status for one banking service operation."""

    action_path: str = "/service-requests"

    operation: str = Field(
        description="Canonical machine-readable operation code; never translate",
    )
    display_name: str = Field(
        description="English source label; the agent localizes prose labels",
    )
    availability: str = Field(
        description="Machine-readable availability code, for example "
        "SERVICE_OPERATION_UNAVAILABLE",
    )
    guidance: str = Field(
        description="English source guidance the agent explains in the profile language",
    )
