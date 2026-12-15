from .screenshot_b64 import _screenshot_b64


def _nil_answer_response(page, text: str) -> dict:
    """TNREGINET answered "no documents / records" in the page text; the dialog listener stays attached."""
    print(f"[ec] TNREGINET: {text}", flush=True)
    shot = _screenshot_b64(page)
    return {"status": "success", "pdf": False, "nil": True,
            "message": text, "result_text": text, "result_image_base64": shot}
