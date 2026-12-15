import os

from ..state import S


def _status():
    return {"logged_in": bool(S["logged_in"]), "since": S["login_at"] or None,
            "configured": bool(os.environ.get("GIS_MOBILE") and os.environ.get("GIS_PASSWORD"))}
