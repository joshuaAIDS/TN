from services import eservices_shared

from ..state import S


def _debug(tag):
    pages = [S["page"]] if S.get("page") else []
    return eservices_shared.save_debug(pages, f"tngis_{tag}")
