import importlib
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
FETCHER = REPO / "fetcher"
TESTS = REPO / "tests"
BASELINE = TESTS / "baseline"

for p in (REPO, FETCHER):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

MODULES = {
    "map_app": "server",
    "bridge": "fetcher_bridge",
    "ec_loans": "services.ec_loans",
    "eservices_shared": "services.eservices_shared",
    "ec_service": "services.ec_service",
}

STATIC_ROOT = REPO


def load(name: str):
    return importlib.import_module(MODULES[name])


def load_mock_fetcher():
    import importlib.util

    spec = importlib.util.spec_from_file_location("mock_fetcher", REPO / "tools" / "mock_fetcher.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod
