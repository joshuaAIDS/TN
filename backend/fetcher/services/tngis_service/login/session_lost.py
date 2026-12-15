import time

from ..state import S
from .login_form_open import _login_form_open


def _session_lost(page):
    lost = _login_form_open(page)
    if lost:
        print(f"[tngis] GI Viewer is showing its login again (page: {page.url}). "
              f"Logged in {int((time.time() - S['login_at']) / 60) if S['login_at'] else '?'} min ago.", flush=True)
    return lost
