"""TNGIS service: URLs, folders and the speed settings (all overridable in fetcher/.env)."""
import os

_FETCHER = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def _num(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


VIEWER_URL = os.environ.get("TNGIS_URL", "https://tngis.tn.gov.in/apps/gi_viewer/index.html")
MAP_URL = os.environ.get("TNGIS_MAP_URL", "https://tngis.tn.gov.in/apps/gi_viewer/map-viewer/index.html")
DOWNLOAD_DIR = os.path.join(_FETCHER, "downloads", "tngis")
os.makedirs(DOWNLOAD_DIR, exist_ok=True)

# Browser profile kept between fetcher restarts, so a GI Viewer login can survive a restart. It holds the
# account's session cookies: it is git-ignored and must stay outside downloads/ (that folder is swept).
# TNGIS_PROFILE_DIR=off uses a fresh profile each time.
PROFILE_DIR = os.environ.get("TNGIS_PROFILE_DIR", "").strip() or os.path.join(_FETCHER, "tngis_profile")
if PROFILE_DIR.lower() in ("off", "none", "false", "0"):
    PROFILE_DIR = ""

WARMUP = os.environ.get("TNGIS_WARMUP", "true").strip().lower() not in ("false", "0", "no", "off")
KEEPALIVE_MIN = _num("TNGIS_KEEPALIVE_MIN", 10)     # touch the login when idle this long; 0 = off
MAP_WAIT_S = _num("TNGIS_MAP_WAIT_S", 6)            # how long to look for the map object before using "my location"
FORM_FRESH_S = _num("TNGIS_FORM_FRESH_S", 600)      # a prefilled login form older than this is loaded again
