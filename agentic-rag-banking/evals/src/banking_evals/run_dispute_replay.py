"""Compatibility exports for dispute replay consumers."""
from banking_evals.disputes.baseline import DeterministicIntake as DeterministicIntake, normalized as normalized, run_baseline as run_baseline
from banking_evals.disputes.reports import rescore as rescore, case_latency as case_latency, compare_reports as compare_reports, write_artifacts as write_artifacts
from banking_evals.disputes.cli import execute_case as execute_case, main_async as main_async, main as main
from banking_evals.evidence import sanitize as sanitize

if __name__ == "__main__":
    raise SystemExit(main())
