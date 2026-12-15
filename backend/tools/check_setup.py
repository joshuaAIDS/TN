"""PlotChoice – setup check. Run:  python tools\\check_setup.py
Checks Python, libraries, Chromium, map data, fetcher settings and ports, and says what to fix.
It never prints your API keys.
"""
import argparse
import importlib
import os
import socket
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import states as S  # noqa: E402

_ap = argparse.ArgumentParser(add_help=False)
S.add_state_args(_ap)
_args, _ = _ap.parse_known_args()
STATE = S.resolve_state(_args.state)
CFG = S.state_config(STATE)

OK, WARN, BAD = "OK  ", "WARN", "FAIL"
problems = 0


WINDOWS = os.name == "nt"


def adapt(text: str) -> str:
    """Show commands the way this computer needs them (Windows vs macOS/Linux)."""
    if WINDOWS or not text:
        return text
    return (text.replace("\\", "/").replace(".bat", ".sh").replace("copy ", "cp ")
                .replace("setup.sh", "./setup.sh").replace("start_all.sh", "./start_all.sh"))


def line(status, what, fix=""):
    global problems
    if status == BAD:
        problems += 1
    what, fix = adapt(what), adapt(fix)
    print(f"[{status}] {what}" + (f"\n        -> {fix}" if fix else ""))


print("PlotChoice setup check\n" + "=" * 24)

# 1. Python
v = sys.version_info
if v >= (3, 10):
    line(OK, f"Python {v.major}.{v.minor}.{v.micro} ({sys.executable})")
else:
    line(BAD, f"Python {v.major}.{v.minor} is too old", "Install Python 3.11 or 3.12 from python.org (tick 'Add python.exe to PATH').")

# 1b. HTTPS certificates (python.org builds on macOS need "Install Certificates.command")
try:
    import ssl, urllib.request
    urllib.request.urlopen("https://www.google.com", timeout=6, context=ssl.create_default_context()).close()
    line(OK, "HTTPS works from Python (AI providers, downloads)")
except Exception as e:
    msg = str(e)
    if "CERTIFICATE_VERIFY_FAILED" in msg:
        line(BAD, "Python cannot verify HTTPS certificates",
             "macOS: open Applications > Python 3.12 and double-click 'Install Certificates.command'")
    else:
        line(WARN, f"Could not reach the internet from Python ({msg[:70]})", "Check your connection / proxy.")

# 2. Libraries
libs = {"pyarrow": "map", "shapely": "map", "numpy": "map", "pypdf": "map + fetcher",
        "fastapi": "fetcher", "uvicorn": "fetcher", "pydantic": "fetcher",
        "playwright": "fetcher", "dotenv": "fetcher", "truststore": "HTTPS like the browser"}
missing = []
for mod, part in libs.items():
    try:
        m = importlib.import_module(mod)
        ver = getattr(m, "__version__", "")
        if mod == "shapely" and ver and int(ver.split(".")[0]) < 2:
            line(BAD, f"shapely {ver} (needs 2.x)", "python -m pip install --upgrade shapely")
        else:
            line(OK, f"{mod} {ver}".strip() + f"  ({part})")
    except Exception:
        missing.append(mod)
        line(BAD, f"{mod} not installed ({part})")
if missing:
    print(adapt("        -> run setup.bat, or:  python -m pip install -r requirements.txt -r fetcher\\requirements.txt"))

# 3. Chromium for Playwright
try:
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        path = pw.chromium.executable_path
    if path and os.path.exists(path):
        line(OK, "Playwright Chromium installed")
    else:
        line(BAD, "Playwright Chromium not installed", "python -m playwright install chromium")
except Exception as e:
    line(WARN, f"Could not check Chromium ({str(e).splitlines()[0][:80]})", "python -m playwright install chromium")

# 4. Map data
for st_code, data in S.state_sources(HERE, STATE, _args.data_dir):
    st_cfg = S.state_config(st_code)
    statewide = os.path.exists(os.path.join(data, "districts", "index.json"))
    need = (["districts/index.json", "villages_index.json", "names.json", "highways.geojson"] if statewide
            else ["parcels.parquet", "villages.geojson", "names.json", "highways.geojson"])
    miss = [f for f in need if not os.path.exists(os.path.join(data, f))]
    if miss:
        flag = f" --state {st_code}" if st_code != "TN" else ""
        ex = "Guntur Krishna" if st_code == "AP" else "Pudukkottai Coimbatore"
        line(BAD, f"Map data missing ({st_cfg['name']}): {', '.join(miss)}",
             f"Build it:  python tools\\add_district.py{flag} {ex}")
    else:
        if statewide:
            import json as _j
            idx = _j.load(open(os.path.join(data, "districts", "index.json"), encoding="utf-8"))["districts"]
            line(OK, f"Statewide map data ({st_cfg['name']}): {len(idx)} districts, {sum(d['parcels'] for d in idx):,} plots (loaded on demand)")
        mb = os.path.getsize(os.path.join(data, "parcels.parquet")) / 1e6 if os.path.exists(os.path.join(data, "parcels.parquet")) else 0
        try:
            import json
            raw = open(os.path.join(data, "names.json"), "rb").read()
            try:
                names = json.loads(raw.decode("utf-8"))
            except UnicodeDecodeError:
                names = json.loads(raw.decode("cp1252"))
            line(OK, f"Map data present ({mb:.0f} MB parcels; districts: {', '.join(sorted(names.get('district', {}).values()))})")
        except Exception:
            line(OK, f"Map data present ({mb:.0f} MB parcels)")
    # optional map layers (each check says "not loaded" in the app when its file is missing)
    flag = f" --state {st_code}" if st_code != "TN" else ""
    layers = [
        ("water_bodies.geojson", "Water body check", f"python tools\\build_water.py{flag}"),
        ("groundwater.json", "Groundwater check", f"python tools\\build_groundwater.py --download{flag}"),
        ("burial_grounds.geojson", "Burial ground check", f"python tools\\build_osm_layers.py{flag}"),
        ("power_lines.geojson", "HT power line check", f"python tools\\build_osm_layers.py{flag}"),
        ("amenities.geojson", "Nearby places (schools, hospitals, transport, landfills)", f"python tools\\build_osm_layers.py nearby{flag}"),
        ("osm_zones.geojson", "Railway, aerodrome, quarry and defence land checks", f"python tools\\build_all.py --only osm{flag}"),
        (f"soil/{st_cfg['soil_file']}", "Soil type check", f"python tools\\build_soil.py{flag}"),
    ]
    if st_code == "TN":
        layers.append(("flood/chennai_flood_hazard.geojson", "Chennai flood hazard check", "python tools\\build_flood_hazard.py"))
    for f, what, how in layers:
        if os.path.exists(os.path.join(data, f)):
            line(OK, f"{what}: {os.path.basename(data)}\\{f} present")
        else:
            line(WARN, f"{what}: {os.path.basename(data)}\\{f} missing (the report will say 'Not checked')", f"Optional, one time: {how}")
    if not os.path.exists(os.path.join(data, "road_notifications.json")):
        line(WARN, f"{os.path.basename(data)}\\road_notifications.json missing (no gazette notices loaded)", "Optional. See 'Road widening notices' in README.")

# 5. Fetcher settings
env = os.path.join(HERE, "fetcher", ".env")
if not os.path.exists(env):
    line(WARN, "fetcher\\.env not found", "copy fetcher\\.env.example fetcher\\.env   (setup.bat does this)")
else:
    vals = {}
    for raw in open(env, encoding="utf-8", errors="ignore"):
        raw = raw.strip()
        if raw and not raw.startswith("#") and "=" in raw:
            k, val = raw.split("=", 1)
            vals[k.strip()] = val.strip()
    keys = [k for k in ("ANTHROPIC_API_KEY", "GEMINI_API_KEY", "GROQ_API_KEY") if vals.get(k)]
    line(OK, "fetcher\\.env found" + (f"; AI keys set: {', '.join(k.split('_')[0].title() for k in keys)}" if keys else "; no AI keys (optional)"))
    if vals.get("GIS_MOBILE") and vals.get("GIS_PASSWORD"):
        line(OK, "TNGIS GI Viewer login set (Patta + FMB without OTP) – keep .env private")
    else:
        line(WARN, "No TNGIS GI Viewer login in fetcher\\.env (GIS_MOBILE / GIS_PASSWORD)",
             "Optional: your own GI Viewer account. Without it, Patta/FMB use eservices (OTP).")
    if (vals.get("EC_USE_AI", "").lower() == "true" or vals.get("UPLOAD_USE_AI", "").lower() == "true") and not keys:
        line(WARN, "EC_USE_AI / UPLOAD_USE_AI is true but no AI key is set", "Add a key to fetcher\\.env, or set them to false.")

# 6. Ports
for port, what in ((8000, "map (server.py)"), (8001, "fetcher (uvicorn)")):
    s = socket.socket()
    s.settimeout(0.5)
    busy = s.connect_ex(("127.0.0.1", port)) == 0
    s.close()
    if busy:
        line(WARN, f"Port {port} is already in use – {what} may already be running",
             "Fine if it's PlotChoice. Otherwise close the other program.")
    else:
        line(OK, f"Port {port} free for the {what}")

print("=" * 24)
print(adapt("All good – start with start_all.bat") if problems == 0 else f"{problems} problem(s) – fix the FAIL lines above, then run this again.")
sys.exit(1 if problems else 0)