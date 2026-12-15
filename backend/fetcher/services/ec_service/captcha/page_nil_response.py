from .detach_dialog import _detach_dialog
from .screenshot_b64 import _screenshot_b64


def _page_nil_response(page, on_dialog, line: str) -> dict:
    """A new "no documents / records" line appeared on the page itself."""
    print(f"[ec] TNREGINET: {line}", flush=True)
    _detach_dialog(page, on_dialog)
    shot = _screenshot_b64(page)
    return {"status": "success", "pdf": False, "nil": True,
            "message": line, "result_image_base64": shot}
