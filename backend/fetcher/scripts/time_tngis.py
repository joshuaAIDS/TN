"""Time the TNGIS GI Viewer login (and optionally one plot lookup) on the live site.

  cd backend/fetcher
  python scripts/time_tngis.py                                   # login only
  python scripts/time_tngis.py --lat 13.03 --lon 80.10 --survey 12   # login, then one lookup

Uses GIS_MOBILE / GIS_PASSWORD from fetcher/.env. The captcha picture is saved to debug/tngis_captcha.png;
open it, type the text here. Prints how long each step took and a summary at the end. With the kept browser
profile a second run may log in without a captcha; pass --fresh to start from an empty profile.
"""
import argparse
import os
import sys
import time

FETCHER = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, FETCHER)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--lat", type=float)
    ap.add_argument("--lon", type=float)
    ap.add_argument("--survey", default="")
    ap.add_argument("--fresh", action="store_true", help="do not use the kept browser profile")
    a = ap.parse_args()
    if a.fresh:
        os.environ["TNGIS_PROFILE_DIR"] = "off"

    import base64
    import importlib

    from services import tngis_service as T
    start_mod = importlib.import_module("services.tngis_service.login.start_login")
    warm_mod = importlib.import_module("services.tngis_service.login.warm_up")

    rows = []

    def timed(name, fn, *args):
        t0 = time.time()
        try:
            return fn(*args)
        finally:
            rows.append((name, time.time() - t0))
            print(f"  {name}: {rows[-1][1]:.1f} s", flush=True)

    print("TNGIS timing (live site)")
    page = timed("start the browser", T._ensure_browser)
    restored = bool(T.config.PROFILE_DIR) and timed("check the kept login", warm_mod._restore, page)
    if restored:
        T.S.update(logged_in=True, login_at=time.time())
        print("  the kept profile is still logged in: no captcha needed")
    else:
        timed("load and fill the login form (warm-up)", start_mod._fill_form, page)
        r = timed("captcha shown when the form was prepared", T.start_login)
        while r.get("status") == "captcha" or r.get("status") == "login_failed":
            img = r.get("captcha_image_base64", "")
            path = os.path.join(FETCHER, "debug", "tngis_captcha.png")
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "wb") as f:
                f.write(base64.b64decode(img.split(",", 1)[-1]))
            if r.get("message"):
                print(f"  {r['message']}")
            text = input(f"  captcha saved to {path}; type it: ").strip()
            r = timed("log in after the captcha (incl. opening the map)", T.submit_login, text)
        if r.get("status") != "logged_in":
            print(f"  login did not go through: {r}")
            return 1

    if a.lat is not None and a.lon is not None:
        out = timed("plot lookup", T.lookup, {"survey_no": a.survey, "lat": a.lat, "lon": a.lon})
        print(f"  lookup status: {out.get('status')} · ULPIN {out.get('info', {}).get('ulpin')!r} · "
              f"owners {len(out.get('owners', []))} · fmb {'yes' if out.get('fmb') else 'no'}")

    print("\nSummary")
    for name, s in rows:
        print(f"  {s:6.1f} s  {name}")
    print(f"  {sum(s for _, s in rows):6.1f} s  total (time spent typing the captcha excluded)")
    T._close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
