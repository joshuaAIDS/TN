import os
import time

from ..config import DOWNLOAD_DIR
from ..state import S


def _save_view(page, kind):
    """The newest captured PDF/image, else a screenshot of the panel that just opened."""
    stamp = f"{kind}_{int(time.time() * 1000)}"
    if S["captured"]:
        url, (ct, body, _) = max(S["captured"].items(), key=lambda kv: kv[1][2])
        ext = ".pdf" if "pdf" in ct else ".png" if "png" in ct else ".jpg"
        path = os.path.join(DOWNLOAD_DIR, stamp + ext)
        with open(path, "wb") as f:
            f.write(body)
        S["captured"].clear()
        return {"file": os.path.basename(path), "type": ct, "from": "download"}
    path = os.path.join(DOWNLOAD_DIR, stamp + ".png")
    try:
        heading = {"patta": "Patta View", "fmb": "FMB"}.get(kind, kind)
        done = page.evaluate("""(h) => { const re = new RegExp(h, 'i'); let best = null;
          for (const el of document.querySelectorAll('div, section, .modal, .card')) {
            if (el.offsetParent === null) continue; const t = el.innerText || '';
            if (re.test(t) && el.querySelector('img, canvas, iframe, embed, object, svg, table')) {
              const r = el.getBoundingClientRect(); if (r.width > 200 && r.height > 150 && (!best || r.width * r.height < best.a)) best = {el, a: r.width * r.height}; } }
          if (best) { best.el.setAttribute('data-pc-shot', '1'); return true; } return false; }""", heading)
        if done:
            page.locator("[data-pc-shot='1']").first.screenshot(path=path)
            page.evaluate("() => document.querySelectorAll('[data-pc-shot]').forEach(e => e.removeAttribute('data-pc-shot'))")
        else:
            page.screenshot(path=path)
        return {"file": os.path.basename(path), "type": "image/png", "from": "screenshot"}
    except Exception:
        return None
