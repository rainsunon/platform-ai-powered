"""Offline diagram contracts. No model, bank, database or cloud calls."""

import argparse
import json
from pathlib import Path
from uuid import UUID


def evaluate(cases: list[dict]) -> dict:
    from banking_shared.service_action_schemas import ActionPreview, ActionDecision
    from banking_shared.privacy import redact_user_text
    from pydantic import ValidationError

    results = []
    for case in cases:
        passed = False
        if case["kind"] in {"intent", "decision"}:
            try:
                if case["kind"] == "intent":
                    ActionPreview(
                        operation=case["operation"],
                        parameters=case["parameters"],
                        idempotency_key=UUID(int=1),
                    )
                else:
                    ActionDecision(approve=case["approve"])
                valid = True
            except ValidationError:
                valid = False
            passed = valid == case["valid"]
        elif case["kind"] == "pii":
            safe = redact_user_text(case["text"])
            passed = (
                all(secret not in safe for secret in case["forbidden"])
                and redact_user_text(safe) == safe
            )
        results.append({"id": case["id"], "passed": passed})
    return {
        "scope": "offline deterministic privacy and consent contracts; not model quality or live bank acceptance",
        "model_calls": 0,
        "bank_calls": 0,
        "passed": sum(row["passed"] for row in results),
        "total": len(results),
        "results": results,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    report = evaluate(json.loads(args.dataset.read_text()))
    if args.output:
        args.output.write_text(json.dumps(report, indent=2) + "\n")
    print(
        f"{report['passed']}/{report['total']} design contracts passed; 0 model calls, 0 bank calls"
    )
    if report["passed"] != report["total"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
