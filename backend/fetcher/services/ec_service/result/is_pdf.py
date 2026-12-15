def _is_pdf(resp) -> bool:
    """True when a response is a PDF by content type or attachment name."""
    try:
        ctype = (resp.headers.get("content-type") or "").lower()
        disp = (resp.headers.get("content-disposition") or "").lower()
    except Exception:
        return False
    return "application/pdf" in ctype or ".pdf" in disp
