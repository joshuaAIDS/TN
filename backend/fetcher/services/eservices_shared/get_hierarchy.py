"""get_hierarchy: the harvested District -> Taluk -> Village hierarchy."""
from core.json_files import read_json

from .constants import HIERARCHY_PATH


def get_hierarchy() -> dict:
    return read_json(HIERARCHY_PATH)
