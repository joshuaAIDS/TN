from .page_text import _body_text
from .patterns import _BAD_CAPTCHA_RE, _NIL_RE


def _page_answer(page, text: str | None = None):
    """("nil", text), ("captcha", text) or (None, "") from the page text."""
    body = _body_text(page, timeout=3000) if text is None else text
    m = _NIL_RE.search(body)
    if m:
        return "nil", m.group(0).strip()
    m = _BAD_CAPTCHA_RE.search(body)
    if m:
        return "captcha", m.group(0).strip()
    return None, ""
