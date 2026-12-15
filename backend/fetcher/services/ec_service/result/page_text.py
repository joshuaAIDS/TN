def _body_text(page, timeout: int = 4000) -> str:
    """Visible text of the page body, or '' when it cannot be read."""
    try:
        return page.locator("body").inner_text(timeout=timeout)
    except Exception:
        return ""
