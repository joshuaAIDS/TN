"""_village_cache_path: on-disk cache file for one district/taluk village list."""
import os

from .constants import VILLAGE_CACHE_DIR


def _village_cache_path(district_value: str, taluk_value: str) -> str:
    key = f"{district_value}_{taluk_value}".replace(":", "-").replace("/", "-").replace(" ", "_")
    return os.path.join(VILLAGE_CACHE_DIR, f"{key}.json")
