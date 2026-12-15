def _panel_text(page, heading, must=None):
    """innerText of the smallest visible box that contains the heading (and the 'must' words)."""
    try:
        return page.evaluate("""([h, must]) => {
          const re = new RegExp(h, 'i'); const need = (must || []).map(m => new RegExp(m, 'i')); let best = null;
          for (const el of document.querySelectorAll('div, section, aside, article, .modal, .popup, .card')) {
            if (el.offsetParent === null) continue; const t = el.innerText || '';
            if (!re.test(t) || t.length > 20000 || !need.every(n => n.test(t))) continue;
            if (t.length <= h.length + 20) continue;
            if (!best || t.length < best.innerText.length) best = el;
          } return best ? best.innerText : ''; }""", [heading, must or []])
    except Exception:
        return ""
