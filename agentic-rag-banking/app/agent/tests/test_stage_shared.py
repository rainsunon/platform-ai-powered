import importlib.util
from pathlib import Path
import pytest

spec = importlib.util.spec_from_file_location("stage_shared", Path(__file__).resolve().parents[1] / "scripts/stage_shared.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def test_packaging_stages_consistent_noneditable_sources_and_restores(tmp_path):
    project = tmp_path / "agent"; project.mkdir()
    shared = tmp_path / "business-api/shared"; (shared / "src/banking_shared").mkdir(parents=True)
    (shared / "src/banking_shared/__init__.py").write_text("")
    (shared / "pyproject.toml").write_text('[project]\nname="banking-shared"\nversion="0.1.0"\n')
    requirements = ".\n../business-api/shared\n"
    pyproject = '[tool.uv.sources]\nbanking-shared = { path = "../business-api/shared", editable = true }\n'
    (project / "requirements.txt").write_text(requirements)
    (project / "pyproject.toml").write_text(pyproject)
    module.prepare(project)
    assert "./bundled-shared" in (project / "requirements.txt").read_text()
    assert 'path = "./bundled-shared", editable = false' in (project / "pyproject.toml").read_text()
    assert (project / "bundled-shared/src/banking_shared/__init__.py").is_file()
    with pytest.raises(RuntimeError): module.prepare(project)
    module.clean(project)
    assert (project / "requirements.txt").read_text() == requirements
    assert (project / "pyproject.toml").read_text() == pyproject
    assert not (project / "bundled-shared").exists()
