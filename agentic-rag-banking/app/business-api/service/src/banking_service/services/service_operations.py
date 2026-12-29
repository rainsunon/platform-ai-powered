"""Canonical service availability policy; bank integrations remain unconfigured."""
from banking_shared.service_operations import SERVICE_OPERATION_UNAVAILABLE, list_operations, request_operation

__all__ = ["SERVICE_OPERATION_UNAVAILABLE", "list_operations", "request_operation"]
