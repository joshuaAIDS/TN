"""PlotChoice – setup check. Run:  python tools\\check_setup.py
Checks Python, libraries, Chromium, map data, fetcher settings and ports, and says what to fix.
It never prints your API keys.
"""
import importlib
import os
import socket
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OK, WARN, BAD = "OK  ", "WARN", "FAIL"
problems = 0


def line(status, what, fix=""):
    global problems
    if status == BAD:
        problems += 1
    print(f"[{status}] {what}" + (f"\n        -> {fix}" if fix else ""))


print("PlotChoice setup check\n" + "=" * 24)

# 1. Python
v = sys.version_info
if v >= (3, 10):
    line(OK, f"Python {v.major}.{v.minor}.{v.micro} ({sys.executable})")
else:
    line(BAD, f"Python {v.major}.{v.minor} is too old", "Install Python 3.11 or 3.12 from python.org (tick 'Add python.exe to PATH').")

# 2. Libraries
libs = {"pyarrow": "map", "shapely": "map", "numpy": "map", "pypdf": "map + fetcher",
        "fastapi": "fetcher", "uvicorn": "fetcher", "pydantic": "fetcher",
        "playwright": "fetcher", "dotenv": "fetcher"}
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
    print("        -> run setup.bat, or:  python -m pip install -r requirements.txt -r fetcher\\requirements.txt")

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
data = os.path.join(HERE, "data")
need = ["parcels.parquet", "villages.geojson", "names.json", "highways.geojson"]
miss = [f for f in need if not os.path.exists(os.path.join(data, f))]
if miss:
    line(BAD, f"Map data missing: {', '.join(miss)}",
         "Build it (downloads ~840 MB once):  python tools\\add_district.py Pudukkottai Coimbatore")
else:
    mb = os.path.getsize(os.path.join(data, "parcels.parquet")) / 1e6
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
if not os.path.exists(os.path.join(data, "road_notifications.json")):
    line(WARN, "data\\road_notifications.json missing (no gazette notices loaded)", "Optional. See 'Road widening notices' in README.")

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
print("All good – start with start_all.bat" if problems == 0 else f"{problems} problem(s) – fix the FAIL lines above, then run this again.")
sys.exit(1 if problems else 0)