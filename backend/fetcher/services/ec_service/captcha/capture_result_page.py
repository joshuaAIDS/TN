import base64


def _capture_result_page(page) -> tuple:
    """(screenshot_b64, body_text[:4000]) of the result page; anything not captured stays ""."""
    result_shot = ""
    result_text = ""
    try:
        result_shot = base64.b64encode(page.screenshot(full_page=True)).decode("utf-8")
        result_text = page.locator("body").inner_text(timeout=5000)[:4000]
    except Exception as e:
        print(f"[ec] result screenshot failed: {e}", flush=True)
    return result_shot, result_text
