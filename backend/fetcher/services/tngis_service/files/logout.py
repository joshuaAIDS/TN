from ..browser.close import _close
from ..state import S


def logout():
    _close()
    S.update(logged_in=False, login_at=0.0)
    return {"status": "logged_out"}
