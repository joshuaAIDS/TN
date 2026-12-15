from core.errors import FetchError

from .captcha_image import _captcha_image


def _safe_captcha(page):
    try:
        return _captcha_image(page)
    except FetchError:
        return ""
