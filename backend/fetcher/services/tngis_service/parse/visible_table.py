def _visible_table(page):
    try:
        return page.evaluate("""() => {
          const tables = [...document.querySelectorAll('table')].filter(t => t.offsetParent !== null);
          const t = tables[tables.length - 1]; if (!t) return [];
          return [...t.rows].map(r => [...r.cells].map(c => c.innerText.trim())).filter(r => r.some(Boolean)); }""")
    except Exception:
        return []
