from ..save_debug_screenshot import _save_debug_screenshot
from .fresh_captcha import _fresh_captcha_b64


def _stuck_response(page, messages: list) -> dict:
    """No result link and no usable answer: report what the portal said, with a new captcha if the form remains."""
    portal_says = " | ".join(dict.fromkeys(messages)) or "no message"
    print(f"[ec] no result after search. URL={page.url} portal says: {portal_says}", flush=True)
    debug_path = _save_debug_screenshot(page, "stuck_after_search")
    new_captcha = _fresh_captcha_b64(page)
    return {
        "status": "retry" if new_captcha else "error",
        "message": f"TNREGINET says: {portal_says}. (Debug screenshot: {debug_path})",
        "captcha_image_base64": new_captcha,
    }
