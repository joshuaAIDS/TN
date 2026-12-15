import base64


def _screenshot_b64(page) -> str:
    """Full-page screenshot as base64, or "" if it can't be taken."""
    try:
        return base64.b64encode(page.screenshot(full_page=True)).decode("utf-8")
    except Exception:
        return ""
