from services.tamil import match_key


def _tamil_key(s: str) -> str:
    """Sound-alike key used when the searched name is in Tamil script."""
    return match_key(s)
