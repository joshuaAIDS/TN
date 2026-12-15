from ..state import S


def _visible_message(page):
    if S.get("dialogs"):
        return S["dialogs"][-1]
    try:
        return page.evaluate("""() => { const sel = '.toast, .swal2-popup, .alert, .error, .invalid-feedback, [role=alert], .text-danger';
          const t = [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null).map(e => e.innerText.trim()).filter(Boolean);
          return t.length ? t[t.length - 1].slice(0, 200) : ''; }""")
    except Exception:
        return ""
