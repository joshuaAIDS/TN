import os

from playwright.sync_api import sync_playwright

from core.config import PLAYWRIGHT_HEADLESS
from services import eservices_shared
from services.eservices_shared.browser import CHANNEL

from ..config import PROFILE_DIR
from ..state import S
from .capture import _capture
from .close import _close


# The viewer keeps its map private; this init script notes the map object when it is created so the map can be
# moved to the plot, as a person would pan there.
_MAP_HOOK = r"""(() => {
  const hookOl = ol => { try { for (const C of [ol.PluggableMap, ol.Map]) { if (!C || !C.prototype || C.prototype.__pc) continue;
      const P = C.prototype, orig = P.render; P.__pc = 1; P.render = function () { window.__pcOlMap = this; return orig.apply(this, arguments); }; } } catch (e) {} };
  const hookL = L => { try { L.Map.addInitHook(function () { window.__pcLeafletMap = this; }); } catch (e) {} };
  let _ol, _L;
  try { Object.defineProperty(window, 'ol', {configurable: true, get() { return _ol; }, set(v) { _ol = v; hookOl(v); }}); } catch (e) {}
  try { Object.defineProperty(window, 'L', {configurable: true, get() { return _L; }, set(v) { _L = v; hookL(v); }}); } catch (e) {}
  window.__pcHookLate = () => { if (window.ol) hookOl(window.ol); window.dispatchEvent(new Event('resize')); };
})();"""

# Granting geolocation avoids the permission prompt; lookup sets it to the plot so "my location" goes there.
_CONTEXT = dict(viewport={"width": 1440, "height": 900}, permissions=["geolocation"],
                geolocation={"latitude": 11.1, "longitude": 78.6}, ignore_https_errors=False)


def _persistent_context(pw):
    """A context on the kept profile (cookies and local storage survive a fetcher restart); None if it fails."""
    os.makedirs(PROFILE_DIR, exist_ok=True)
    kw = dict(_CONTEXT, headless=PLAYWRIGHT_HEADLESS)
    for channel in ([CHANNEL] if CHANNEL and CHANNEL.lower() not in ("chromium", "none") else []) + [None]:
        try:
            ctx = pw.chromium.launch_persistent_context(PROFILE_DIR, **({"channel": channel} if channel else {}), **kw)
            print(f"[tngis] browser profile kept in {PROFILE_DIR} ({channel or 'chromium'})", flush=True)
            return ctx
        except Exception as e:  # noqa: BLE001  profile locked or browser missing: try the next one
            print(f"[tngis] kept profile unavailable with {channel or 'chromium'}: {str(e).splitlines()[0]}", flush=True)
    return None


def _ensure_browser():
    if S["page"] is not None:
        try:
            S["page"].title()
            return S["page"]
        except Exception:
            _close()
    S["pw"] = sync_playwright().start()
    ctx = _persistent_context(S["pw"]) if PROFILE_DIR else None
    if ctx is None:
        S["browser"] = eservices_shared.launch_browser(S["pw"], PLAYWRIGHT_HEADLESS)
        ctx = S["browser"].new_context(**_CONTEXT)
    S["context"] = ctx
    ctx.on("response", _capture)
    ctx.add_init_script(_MAP_HOOK)
    S["page"] = ctx.pages[0] if ctx.pages else ctx.new_page()
    S["page"].on("dialog", lambda d: (S.setdefault("dialogs", []).append(d.message), d.dismiss()))
    return S["page"]
