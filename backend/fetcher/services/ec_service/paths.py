"""Filesystem locations used by the EC service."""
import os

_FETCHER_DIR = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))

DOWNLOAD_DIR = os.path.join(_FETCHER_DIR, "downloads", "ec")
os.makedirs(DOWNLOAD_DIR, exist_ok=True)

DEBUG_DIR = os.path.join(_FETCHER_DIR, "debug")
os.makedirs(DEBUG_DIR, exist_ok=True)

# Zone -> District -> SRO codes and labels harvested from the English-locale form; refresh when TNREGINET's
# offices change.
HIERARCHY_PATH = os.path.join(_FETCHER_DIR, "data", "ec_tn_hierarchy.json")

# Village lists are fetched per SRO on first use and kept here.
VILLAGE_CACHE_DIR = os.path.join(_FETCHER_DIR, "data", "ec_villages_cache")
os.makedirs(VILLAGE_CACHE_DIR, exist_ok=True)

# Document Number mode has its own statewide SRO list.
DOCUMENT_SRO_PATH = os.path.join(_FETCHER_DIR, "data", "ec_document_sros.json")
