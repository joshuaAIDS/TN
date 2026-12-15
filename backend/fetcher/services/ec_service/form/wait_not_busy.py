def _wait_not_busy(page, timeout_ms: int = 20000) -> None:
    """TNREGINET covers the page with #fadeBackground / #statusbar while it works."""
    try:
        page.wait_for_function(
            """() => [...document.querySelectorAll('#fadeBackground, #statusbar')]
                     .every(el => el.offsetParent === null || getComputedStyle(el).display === 'none'
                                  || getComputedStyle(el).visibility === 'hidden')""",
            timeout=timeout_ms)
    except Exception:
        pass
