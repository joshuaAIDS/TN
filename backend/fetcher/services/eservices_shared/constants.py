"""eservices.tn.gov.in URL, form selectors, data paths and settings."""
import os

ESERVICES_URL = "https://eservices.tn.gov.in/eservicesnew/index.html"
DISTRICT_SELECT = "#districtCode"
TALUK_SELECT = "#talukCode"
VILLAGE_SELECT = "#villageCode"

_FETCHER_DIR = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
DATA_DIR = os.path.join(_FETCHER_DIR, "data")
HIERARCHY_PATH = os.path.join(DATA_DIR, "eservices_tn_hierarchy.json")
VILLAGE_CACHE_DIR = os.path.join(DATA_DIR, "eservices_villages_cache")
os.makedirs(VILLAGE_CACHE_DIR, exist_ok=True)
DEBUG_DIR = os.path.join(_FETCHER_DIR, "debug")

FORM_TIMEOUT_MS = int(os.environ.get("ESERVICES_FORM_TIMEOUT_MS", "45000"))
OPTIONS_TIMEOUT_MS = int(os.environ.get("ESERVICES_OPTIONS_TIMEOUT_MS", "60000"))
DIRECT_AJAX = os.environ.get("ESERVICES_DIRECT", "true").strip().lower() not in ("false", "0", "no")

# The portal rate-limits by IP (HTTP 429) and then serves an error page instead of its form scripts.
RATE_LIMIT_MSG = ("eservices.tn.gov.in is refusing requests from this connection (HTTP 429, too many requests). "
                  "Wait 30 to 60 minutes and try again.")
