from ..portal_selectors import OK_BUTTON_TEXT
from .detach_dialog import _detach_dialog


def _too_many_response(page, on_dialog, message: str) -> dict:
    """TNREGINET refuses to show an EC with too many schedules on screen."""
    print(f"[ec] TNREGINET: {message}", flush=True)
    _detach_dialog(page, on_dialog)
    try:
        page.get_by_role("button", name=OK_BUTTON_TEXT).click(timeout=2000)
    except Exception:
        pass
    return {"status": "too_many", "message": message}
