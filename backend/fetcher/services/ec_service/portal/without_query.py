def _without_query(url: str) -> str:
    """URL without its query string, for logs."""
    return url.split("?", 1)[0]
