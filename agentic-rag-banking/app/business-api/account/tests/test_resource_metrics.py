"""Every HTTP service uses these shared content-free resource collectors."""

from types import SimpleNamespace
from unittest.mock import MagicMock

from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.metrics.export import InMemoryMetricReader
import pytest

from banking_shared.resource_metrics import ResourceMetrics, register_resource_metrics


def test_resource_metrics_collect_rss_memory_disk_and_threads(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("OTEL_SDK_DISABLED", "false")
    reader = InMemoryMetricReader()
    provider = MeterProvider(metric_readers=[reader])
    sampler = register_resource_metrics(provider.get_meter("test"))
    assert sampler is not None
    try:
        data = reader.get_metrics_data()
        names = {
            metric.name
            for resource in data.resource_metrics
            for scope in resource.scope_metrics
            for metric in scope.metrics
        }
        assert {
            "process.memory.rss",
            "system.memory.available",
            "system.disk.free",
            "process.threads",
        } <= names
        snapshot = sampler.sample()
        assert snapshot["process.memory.rss"] > 0
        assert 0 <= snapshot["system.disk.utilization"] <= 1
        assert 0 <= snapshot["system.memory.utilization"] <= 1
    finally:
        provider.shutdown()


def test_resource_registration_is_idempotent_and_can_be_disabled(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    provider = MeterProvider()
    meter = provider.get_meter("test")
    try:
        first = register_resource_metrics(meter)
        assert register_resource_metrics(meter) is first
        monkeypatch.setenv("BANKING_RESOURCE_METRICS_ENABLED", "false")
        assert register_resource_metrics(meter) is None
    finally:
        provider.shutdown()


def test_unavailable_probes_are_omitted_instead_of_fabricated() -> None:
    sampler = ResourceMetrics(MagicMock())
    process = SimpleNamespace(
        cpu_times=MagicMock(side_effect=OSError),
        memory_info=MagicMock(side_effect=OSError),
    )
    sampler._process = process
    sampler._psutil = SimpleNamespace(
        Error=OSError,
        cpu_times=MagicMock(side_effect=OSError),
        virtual_memory=MagicMock(side_effect=OSError),
        disk_usage=MagicMock(side_effect=OSError),
    )
    assert sampler.sample() == {}


def test_cpu_is_sampled_as_normalized_delta_without_blocking(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import banking_shared.resource_metrics as module
    from collections import namedtuple

    cpu = namedtuple("Cpu", "user system idle guest")
    sampler = ResourceMetrics(MagicMock())
    monkeypatch.setattr(module.time, "monotonic", MagicMock(side_effect=[10.0, 12.0]))
    sampler._process = SimpleNamespace(
        cpu_times=MagicMock(
            side_effect=[
                SimpleNamespace(user=0, system=0),
                SimpleNamespace(user=2, system=0),
            ]
        ),
        memory_info=MagicMock(side_effect=OSError),
    )
    sampler._psutil = SimpleNamespace(
        Error=OSError,
        cpu_count=lambda: 2,
        cpu_times=MagicMock(side_effect=[cpu(10, 10, 80, 0), cpu(20, 20, 100, 0)]),
        virtual_memory=MagicMock(side_effect=OSError),
        disk_usage=MagicMock(side_effect=OSError),
    )
    assert "process.cpu.utilization" not in sampler.sample()
    sample = sampler.sample()
    assert sample["system.cpu.utilization"] == pytest.approx(0.5)
    assert sample["process.cpu.utilization"] == pytest.approx(0.5)
