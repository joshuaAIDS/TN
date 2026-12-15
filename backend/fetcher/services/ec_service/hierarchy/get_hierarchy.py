from core.json_files import read_json

from ..paths import HIERARCHY_PATH


def get_hierarchy() -> dict:
    return read_json(HIERARCHY_PATH)
