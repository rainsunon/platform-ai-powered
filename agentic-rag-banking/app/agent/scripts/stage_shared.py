"""Bundle Shared beside the Agent for an isolated Foundry source build."""
from pathlib import Path
import shutil
import sys


def prepare(project: Path) -> None:
    target = project / "bundled-shared"
    backup = project / ".requirements.prepackage"
    project_backup = project / ".pyproject.prepackage"
    requirements = project / "requirements.txt"
    pyproject = project / "pyproject.toml"
    source = project.parent / "business-api" / "shared"
    source_setting = 'path = "../business-api/shared", editable = true'
    if target.exists() or backup.exists() or project_backup.exists():
        raise RuntimeError("Shared staging already exists; run stage_shared.py clean first")
    if "../business-api/shared" not in requirements.read_text() or source_setting not in pyproject.read_text():
        raise RuntimeError("Agent manifests do not contain the expected Shared dependency")
    shutil.copyfile(requirements, backup)
    shutil.copyfile(pyproject, project_backup)
    try:
        target.mkdir()
        shutil.copyfile(source / "pyproject.toml", target / "pyproject.toml")
        shutil.copytree(source / "src", target / "src", ignore=shutil.ignore_patterns("__pycache__", "*.egg-info", "*.pyc"))
        requirements.write_text(backup.read_text().replace("../business-api/shared", "./bundled-shared"))
        # uv and pip source builds must resolve the same non-editable local package.
        pyproject.write_text(project_backup.read_text().replace(source_setting, 'path = "./bundled-shared", editable = false'))
    except BaseException:
        clean(project)
        raise


def clean(project: Path) -> None:
    for backup_name, original in [(".requirements.prepackage", "requirements.txt"), (".pyproject.prepackage", "pyproject.toml")]:
        backup = project / backup_name
        if backup.exists():
            shutil.copyfile(backup, project / original)
            backup.unlink()
    shutil.rmtree(project / "bundled-shared", ignore_errors=True)


if __name__ == "__main__":
    actions = {"prepare": prepare, "clean": clean}
    if len(sys.argv) != 2 or sys.argv[1] not in actions:
        raise SystemExit("Usage: stage_shared.py prepare|clean")
    actions[sys.argv[1]](Path(__file__).resolve().parents[1])
