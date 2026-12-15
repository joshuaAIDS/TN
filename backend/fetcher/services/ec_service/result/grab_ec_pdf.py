import time

from core.errors import FetchError

from ..save_debug_screenshot import _save_debug_screenshot
from .is_pdf import _is_pdf


def _write_pdf(path: str, body: bytes) -> bool:
    if body[:4] != b"%PDF":
        return False
    with open(path, "wb") as f:
        f.write(body)
    return True


def _refetch_tab(context, popups: list, pdf_path: str) -> bool:
    """Fetch a new tab's URL with the session cookies; True when it was the EC PDF."""
    for p in popups:
        url = p.url or ""
        if not url.startswith("http"):
            continue
        try:
            if _write_pdf(pdf_path, context.request.get(url, timeout=30000).body()):
                return True
        except Exception as e:
            print(f"[ec] refetch of {url} failed: {e}", flush=True)
    return False


def _no_pdf_error(page, popups: list) -> FetchError:
    shots = [_save_debug_screenshot(page, "no_download_after_click")]
    for i, p in enumerate(popups):
        try:
            shots.append(_save_debug_screenshot(p, f"ec_new_tab_{i}"))
        except Exception:
            pass
    tabs = ", ".join((p.url or "(blank)") for p in popups) or "none"
    print(f"[ec] no PDF. new tabs: {tabs}", flush=True)
    why = ("clicking 'Click here' opened no new tab and started no download" if not popups
           else f"a new tab opened ({tabs}) but it did not contain a PDF")
    return FetchError(f"The EC search on tnreginet.gov.in worked, but {why}. Debug screenshots: {'; '.join(shots)}", 502)


def _grab_ec_pdf(page, context, download_link, pdf_path: str, wait_s: int = 45) -> str:
    """Click "Click here" and save the EC PDF, whichever way TNREGINET sends it; returns how it was saved."""
    # Headless Chromium turns the EC tab into a download; a visible Chrome shows it in its PDF viewer instead,
    # so a download, a PDF response on any tab and a new tab to refetch are all watched.
    downloads, pdf_responses, popups = [], [], []
    on_download = downloads.append
    on_response = lambda r: pdf_responses.append(r) if _is_pdf(r) else None
    on_page = lambda p: (popups.append(p), p.on("download", on_download))

    page.on("download", on_download)
    context.on("response", on_response)
    context.on("page", on_page)
    try:
        download_link.click()
        checked = 0
        deadline = time.time() + wait_s
        while time.time() < deadline:
            if downloads:
                downloads[0].save_as(pdf_path)
                return "download"
            for r in pdf_responses[checked:]:
                checked += 1
                try:
                    if _write_pdf(pdf_path, r.body()):
                        return "pdf viewer"
                except Exception:
                    pass
            page.wait_for_timeout(500)
        if _refetch_tab(context, popups, pdf_path):
            return "refetched tab"
        raise _no_pdf_error(page, popups)
    finally:
        for target, ev, fn in ((page, "download", on_download),
                               (context, "response", on_response),
                               (context, "page", on_page)):
            try:
                target.remove_listener(ev, fn)
            except Exception:
                pass
        for p in popups:
            try:
                p.close()
            except Exception:
                pass
