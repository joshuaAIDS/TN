def _close_popups(page):
    """Close the previous parcel box / panels (their × buttons) so the next click starts clean."""
    try:
        page.keyboard.press("Escape")
        page.evaluate("""() => {
          for (const el of document.querySelectorAll('button, span, i, a, div')) {
            if (el.offsetParent === null) continue;
            const t = (el.innerText || el.getAttribute('aria-label') || el.title || '').trim();
            if (/^(×|✕|x|close)$/i.test(t) || el.classList.contains('btn-close') || el.classList.contains('close')) {
              const box = el.closest('div'); if (box && /Land Parcel Information|Ownership Details|Guideline|FMB/i.test(box.parentElement?.innerText || '')) el.click();
            }
          } }""")
        page.wait_for_timeout(500)
    except Exception:
        pass
