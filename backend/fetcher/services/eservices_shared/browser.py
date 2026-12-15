"""launch_browser: installed Google Chrome if present, else Playwright Chromium."""
import os

from playwright.sync_api import Browser, Playwright

SLOW_MO = int(os.environ.get("PLAYWRIGHT_SLOW_MO", "200"))
CHANNEL = os.environ.get("PLAYWRIGHT_CHANNEL", "chrome").strip()


def launch_browser(pw: Playwright, headless: bool) -> Browser:
    """Prefer the installed Google Chrome, which loads eservices more reliably than bundled Chromium."""
    slow_mo = 0 if headless else SLOW_MO
    if CHANNEL and CHANNEL.lower() not in ("chromium", "none"):
        try:
            browser = pw.chromium.launch(channel=CHANNEL, headless=headless, slow_mo=slow_mo)
            print(f"[eservices] browser: installed {CHANNEL}", flush=True)
            return browser
        except Exception as e:
            print(f"[eservices] {CHANNEL} not available ({str(e).splitlines()[0]}); using Playwright Chromium",
                  flush=True)
    return pw.chromium.launch(headless=headless, slow_mo=slow_mo)
