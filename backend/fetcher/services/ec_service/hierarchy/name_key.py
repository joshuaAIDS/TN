import re

from services.eservices_shared.name_key import _name_key as _spelling_key


def _name_key(s: str) -> str:
    """Spelling-insensitive key for an English place name, ignoring any bracketed part."""
    return _spelling_key(re.sub(r"\(.*?\)", " ", (s or "").lower()))
