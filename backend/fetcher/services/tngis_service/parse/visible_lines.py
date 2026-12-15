def _visible_lines(page):
    try:
        return page.evaluate("""() => (document.body.innerText || '').split('\\n').map(s => s.trim()).filter(s => s.length > 1 && s.length < 300)""")
    except Exception:
        return []
