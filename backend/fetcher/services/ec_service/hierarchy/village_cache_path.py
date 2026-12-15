import os

from ..paths import VILLAGE_CACHE_DIR


def _village_cache_path(zone_value: str, district_value: str, sro_value: str) -> str:
    key = f"{zone_value}_{district_value}_{sro_value}".replace(":", "-").replace("/", "-").replace(" ", "_")
    return os.path.join(VILLAGE_CACHE_DIR, f"{key}.json")
