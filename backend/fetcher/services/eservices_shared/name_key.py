"""_name_key: spelling-insensitive key for matching place names."""
import re


def _name_key(s: str) -> str:
    s = re.sub(r"[^a-z]", "", (s or "").lower()).replace("y", "i")
    return re.sub(r"(.)\1+", r"\1", s)
