from .page_text import _body_text


def _page_lines(page, text: str | None = None) -> list:
    """Short visible lines of the page; pass `text` to reuse a body text already read."""
    body = _body_text(page) if text is None else text
    return [" ".join(l.split()) for l in body.splitlines() if 3 < len(l.strip()) < 300]
