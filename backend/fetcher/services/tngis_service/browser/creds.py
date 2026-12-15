import os
import re

from core.errors import FetchError


def _creds():
    mob = os.environ.get("GIS_MOBILE", "").strip()
    pwd = os.environ.get("GIS_PASSWORD", "")
    if not (re.fullmatch(r"\d{10}", mob) and pwd):
        raise FetchError("The TNGIS GI Viewer login is not set. Add GIS_MOBILE (10-digit mobile) and GIS_PASSWORD "
                         "to fetcher/.env, then restart the fetcher.", 400)
    return mob, pwd
