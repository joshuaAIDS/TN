import re


def _click_text(page, text, timeout=8000, exact=False):
    """Click the first visible element whose text matches (button, link, tab, icon label)."""
    pat = re.compile(rf"^\s*{re.escape(text)}\s*$", re.I) if exact else re.compile(re.escape(text), re.I)
    for loc in (page.get_by_role("button", name=pat), page.get_by_role("tab", name=pat),
                page.get_by_role("link", name=pat), page.get_by_text(pat)):
        try:
            n = loc.count()
        except Exception:
            n = 0
        for i in range(min(n, 6)):
            el = loc.nth(i)
            try:
                if el.is_visible():
                    el.click(timeout=timeout)
                    return True
            except Exception:
                continue
    return False
