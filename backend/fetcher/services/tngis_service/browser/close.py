from ..state import S


def _close():
    """Close the browser. map_hint is kept: the next browser reaches the plot the same way."""
    for k in ("page", "context", "browser"):
        try:
            if S.get(k):
                S[k].close()
        except Exception:
            pass
        S[k] = None
    try:
        if S.get("pw"):
            S["pw"].stop()
    except Exception:
        pass
    S.update(pw=None, logged_in=False, map_mode=None, reloaded_once=False, capturing=False, form_at=0.0)
