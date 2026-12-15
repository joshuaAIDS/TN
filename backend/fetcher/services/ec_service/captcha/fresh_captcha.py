import base64

from ..portal_selectors import CAPTCHA_IMAGE, CAPTCHA_INPUT


def _fresh_captcha_b64(page, clear_first: bool = False) -> str:
    """Base64 PNG of the current captcha image, or "" when none appears; clear_first empties the text box."""
    try:
        if clear_first:
            page.locator(CAPTCHA_INPUT).fill("")
        cap = page.locator(CAPTCHA_IMAGE)
        cap.wait_for(state="visible", timeout=8000)
        return base64.b64encode(cap.screenshot()).decode("utf-8")
    except Exception:
        return ""
