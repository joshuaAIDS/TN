from .js import _LOGGED_IN_JS


def _login_form_open(page):
    """True when the GI Viewer is showing its login form (password / captcha box visible)."""
    try:
        st = page.evaluate(_LOGGED_IN_JS)
        return bool(st["cap"] or st["pass"])
    except Exception:
        return False
