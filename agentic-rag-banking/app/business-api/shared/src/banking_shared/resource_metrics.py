"""Content-free process and host metrics collected by the OTel reader thread."""

from __future__ import annotations

import os
import threading
import time
from weakref import WeakKeyDictionary
from typing import Any

from opentelemetry.metrics import Observation


class ResourceMetrics:
    """One bounded snapshot per collection, without a sampler thread or blocking intervals."""

    def __init__(self, meter: Any, disk_path: str = ".") -> None:
        import psutil

        self._psutil = psutil
        self._process = psutil.Process()
        self._disk_path = disk_path
        self._lock = threading.Lock()
        self._last_at = 0.0
        self._values: dict[str, float] = {}
        self._cpu_previous: tuple[float, float, float, float] | None = None
        units = {
            "process.cpu.utilization": "1",
            "system.cpu.utilization": "1",
            "process.memory.rss": "By",
            "process.memory.virtual": "By",
            "system.memory.used": "By",
            "system.memory.available": "By",
            "system.memory.utilization": "1",
            "system.disk.used": "By",
            "system.disk.free": "By",
            "system.disk.utilization": "1",
            "process.threads": "{thread}",
            "process.open_fds": "{descriptor}",
            "process.uptime": "s",
            "system.cpu.logical_count": "{cpu}",
        }
        for name, unit in units.items():
            meter.create_observable_gauge(
                name, callbacks=[self._callback(name)], unit=unit
            )

    def _callback(self, name: str) -> Any:
        def collect(_options: Any) -> list[Observation]:
            values = self.sample()
            return [Observation(values[name])] if name in values else []

        return collect

    def sample(self) -> dict[str, float]:
        with self._lock:
            now = time.monotonic()
            if now - self._last_at < 1:
                return dict(self._values)
            values: dict[str, float] = {}
            psutil = self._psutil
            try:
                cpu = psutil.cpu_times()
                # guest times are already included in user/nice on Linux.
                total = (
                    sum(cpu) - getattr(cpu, "guest", 0) - getattr(cpu, "guest_nice", 0)
                )
                idle = cpu.idle + getattr(cpu, "iowait", 0)
                process_cpu = self._process.cpu_times()
                process_time = process_cpu.user + process_cpu.system
                count = psutil.cpu_count() or 1
                values["system.cpu.logical_count"] = count
                if self._cpu_previous is not None:
                    previous_total, previous_idle, previous_process, previous_at = (
                        self._cpu_previous
                    )
                    if total > previous_total:
                        values["system.cpu.utilization"] = max(
                            0,
                            min(
                                1, 1 - (idle - previous_idle) / (total - previous_total)
                            ),
                        )
                    if now > previous_at:
                        values["process.cpu.utilization"] = max(
                            0,
                            min(
                                1,
                                (process_time - previous_process)
                                / ((now - previous_at) * count),
                            ),
                        )
                self._cpu_previous = (total, idle, process_time, now)
            except (OSError, psutil.Error):
                pass
            try:
                info = self._process.memory_info()
                values.update(
                    {
                        "process.memory.rss": info.rss,
                        "process.memory.virtual": info.vms,
                        "process.threads": self._process.num_threads(),
                        "process.uptime": max(
                            0, time.time() - self._process.create_time()
                        ),
                    }
                )
                if hasattr(self._process, "num_fds"):
                    values["process.open_fds"] = self._process.num_fds()
            except (OSError, psutil.Error):
                pass
            try:
                memory = psutil.virtual_memory()
                values.update(
                    {
                        "system.memory.used": memory.used,
                        "system.memory.available": memory.available,
                        "system.memory.utilization": memory.percent / 100,
                    }
                )
            except (OSError, psutil.Error):
                pass
            try:
                disk = psutil.disk_usage(self._disk_path)
                values.update(
                    {
                        "system.disk.used": disk.used,
                        "system.disk.free": disk.free,
                        "system.disk.utilization": disk.percent / 100,
                    }
                )
            except (OSError, psutil.Error):
                pass
            self._last_at, self._values = now, values
            return dict(values)


_REGISTRATIONS: WeakKeyDictionary = WeakKeyDictionary()
_REGISTRATION_LOCK = threading.Lock()


def register_resource_metrics(meter: Any) -> ResourceMetrics | None:
    """Unsupported probes are omitted, never fabricated as zero utilization."""
    if os.environ.get("BANKING_RESOURCE_METRICS_ENABLED", "true").lower() != "true":
        return None
    with _REGISTRATION_LOCK:
        if meter in _REGISTRATIONS:
            return _REGISTRATIONS[meter]
        try:
            sampler = ResourceMetrics(
                meter, os.environ.get("OBSERVABILITY_DISK_PATH", ".")
            )
        except (ImportError, OSError):
            return None
        _REGISTRATIONS[meter] = sampler
        return sampler
