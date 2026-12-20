import os

EVALS_RUNS = int(os.environ.get("RY-RAG_EVALS_RUNS", "3"))
EVALS_JUDGE_MODEL = os.environ.get("RY-RAG_EVALS_JUDGE_MODEL", "qwen3:14b")
