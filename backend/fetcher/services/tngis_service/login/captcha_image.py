import base64
import re

from playwright.sync_api import TimeoutError as PWTimeout

from core.errors import FetchError

from ..browser.debug import _debug


def _captcha_image(page):
    box = page.get_by_placeholder(re.compile(r"captcha", re.I)).first
    try:
        box.wait_for(state="visible", timeout=8000)
    except PWTimeout:
        raise FetchError(f"The GI Viewer login shows no captcha box; the page may have changed. "
                         f"Debug: {_debug('no_captcha')}", 502)
    # The captcha picture is an <img> or <canvas> near the input in the login form.
    shot = page.evaluate("""() => {
      const input = [...document.querySelectorAll('input')].find(i => /captcha/i.test(i.placeholder || ''));
      let el = input; for (let up = 0; up < 5 && el; up++) {
        el = el.parentElement; if (!el) break;
        const c = el.querySelector('img[src*="captcha" i], canvas, img:not([src*="logo" i]):not([src*="emblem" i])');
        if (c && c !== input) { c.setAttribute('data-pc-captcha', '1'); return true; }
      } return false; }""")
    loc = page.locator("[data-pc-captcha='1']").first if shot else box.locator("xpath=..")
    try:
        return "data:image/png;base64," + base64.b64encode(loc.screenshot(timeout=8000)).decode()
    except Exception:
        raise FetchError(f"The GI Viewer captcha image could not be read. Debug: {_debug('captcha_shot')}", 502)
