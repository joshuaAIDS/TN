"""Read-only JSON data files bundled with the fetcher."""
import json
from functools import lru_cache


@lru_cache(maxsize=16)
def read_json(path: str):
    """Parsed contents of a bundled data file, read once per process."""
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)
