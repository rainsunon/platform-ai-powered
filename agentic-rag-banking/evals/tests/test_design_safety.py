import json
from pathlib import Path
import pytest

pytest.importorskip("banking_shared")
from banking_evals.design_safety import evaluate


def test_offline_design_contracts_are_complete_and_pass():
    cases = json.loads(
        (
            Path(__file__).resolve().parents[1] / "datasets/design_safety.json"
        ).read_text()
    )
    report = evaluate(cases)
    assert report["passed"] == report["total"] == 18
    assert report["model_calls"] == report["bank_calls"] == 0
