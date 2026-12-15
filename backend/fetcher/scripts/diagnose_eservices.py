"""Diagnose, in a visible browser, why the eservices.tn.gov.in District/Taluk/Village lists do not fill.

  python scripts\\diagnose_eservices.py

Runs the View Patta form in up to three browser setups and reports which one gets the district list:
  A  Playwright's Chromium (what the fetcher uses today)
  B  same, but hiding the "automated browser" signals
  C  your installed Google Chrome, hiding the automation signals
For each it prints failed background requests and page errors. No personal data is entered.
"""
import os
import time

from playwright.sync_api import sync_playwright

URL = "https://eservices.tn.gov.in/eservicesnew/index.html"
LINK = "View Patta / Chitta / FMB - ("
DEBUG = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "debug")
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36")
HIDE_AUTOMATION = "Object.defineProperty(navigator, 'webdriver', {get: () => undefined});"


def _real_options(frame, sel):
    out = []
    for o in frame.locator(sel + " option").all():
        v, t = (o.get_attribute("value") or "").strip(), o.inner_text().strip()
        if v and "select" not in t.lower():
            out.append((v, t))
    return out


def _wait(frame, sel, seconds):
    t0 = time.time()
    while time.time() - t0 < seconds:
        got = _real_options(frame, sel)
        if got:
            return got, time.time() - t0
        time.sleep(0.5)
    return [], time.time() - t0


def run(pw, name, launch_kwargs, stealth):
    print(f"\n===== {name} =====")
    try:
        browser = pw.chromium.launch(headless=False, slow_mo=150, **launch_kwargs)
    except Exception as e:
        print(f"   could not start this browser: {str(e).splitlines()[0]}")
        return False
    ctx_kwargs = {"ignore_https_errors": True}
    if stealth:
        ctx_kwargs.update(user_agent=UA, locale="en-IN", viewport={"width": 1366, "height": 800})
    ctx = browser.new_context(**ctx_kwargs)
    if stealth:
        ctx.add_init_script(HIDE_AUTOMATION)
    page = ctx.new_page()
    failed, errors, calls = [], [], []
    page.on("requestfailed", lambda r: failed.append(f"{r.method} {r.url[:110]} -> {r.failure}"))
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text[:160]}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append(f"page error: {str(e)[:160]}"))
    page.on("response", lambda r: calls.append(f"{r.status} {r.request.method} {r.url[:110]}")
            if r.request.resource_type in ("xhr", "fetch") else None)
    ok = False
    try:
        t0 = time.time()
        page.goto(URL, timeout=60000)
        print(f"1. home page loaded in {time.time() - t0:.1f}s · webdriver flag = {page.evaluate('navigator.webdriver')}")
        page.get_by_role("link", name=LINK).first.click()
        page.locator("#districtCode").wait_for(state="attached", timeout=30000)
        d, secs = _wait(page, "#districtCode", 40)
        print(f"2. district options: {len(d)} after {secs:.1f}s · first: {d[:3]}")
        if d:
            want = next(((v, t) for v, t in d if v == "12" or t.lower() == "coimbatore"), d[0])
            page.locator("#districtCode").select_option(value=want[0])
            tl, secs = _wait(page, "#talukCode", 30)
            print(f"3. picked {want} -> taluk options: {len(tl)} after {secs:.1f}s · first: {tl[:3]}")
            if tl:
                tw = next(((v, t) for v, t in tl if v.split('/')[0] == "13" or t.lower() == "perur"), tl[0])
                page.locator("#talukCode").select_option(value=tw[0])
                vl, secs = _wait(page, "#villageCode", 30)
                print(f"4. picked {tw} -> village options: {len(vl)} after {secs:.1f}s · first: {vl[:3]}")
                ok = bool(vl)
    except Exception as e:
        print(f"   stopped: {str(e).splitlines()[0]}")
    print(f"   background (XHR) responses: {len(calls)}")
    for c in calls[:12]:
        print(f"     {c}")
    print(f"   failed requests: {len(failed)}")
    for f in failed[:12]:
        print(f"     {f}")
    print(f"   page errors/warnings: {len(errors)}")
    for e in errors[:12]:
        print(f"     {e}")
    os.makedirs(DEBUG, exist_ok=True)
    try:
        page.screenshot(path=os.path.join(DEBUG, f"diag_{name.split()[0]}.png"), full_page=True)
    except Exception:
        pass
    print(f"   RESULT: {'lists filled' if ok else 'lists did not fill'}")
    browser.close()
    return ok


def main():
    os.makedirs(DEBUG, exist_ok=True)
    with sync_playwright() as pw:
        if run(pw, "A Playwright Chromium (current)", {}, stealth=False):
            print("\n=> The current browser works now (the site may have been slow earlier).")
            return
        if run(pw, "B Chromium, automation hidden", {"args": ["--disable-blink-features=AutomationControlled"]}, stealth=True):
            print("\n=> Fix: hide the automation signals. Send this output; the fetcher will be updated to do B.")
            return
        if run(pw, "C installed Chrome, automation hidden",
               {"channel": "chrome", "args": ["--disable-blink-features=AutomationControlled"]}, stealth=True):
            print("\n=> Fix: use your installed Chrome. Send this output; the fetcher will be updated to do C.")
            return
        print("\n=> None worked. Check the site by hand in normal Chrome (does District fill there?) and send this output.")


if __name__ == "__main__":
    main()
