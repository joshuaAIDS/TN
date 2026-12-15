import os

os.environ["FETCHER_URL"] = "http://127.0.0.1:9"

import _targets  # noqa: E402,F401  (puts the repo and fetcher folders on sys.path)
import pytest  # noqa: E402


def pytest_collection_modifyitems(config, items):
    if config.getoption("-m"):
        return
    skip_live = pytest.mark.skip(reason="needs live portals/AI keys; run with -m live")
    for item in items:
        if "live" in item.keywords:
            item.add_marker(skip_live)
