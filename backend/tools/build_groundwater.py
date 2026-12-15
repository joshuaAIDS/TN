"""Build data/groundwater.json (Tamil Nadu observation wells, depth to water) for PlotChoice.

  python tools/build_groundwater.py --download         # downloads the CGWB PDFs itself (easiest)
  python tools/build_groundwater.py path/to/file.csv   # India Data Portal / India-WRIS CSV
  python tools/build_groundwater.py path/to/file.pdf   # CGWB "water level data for website" PDF

Where to get the data (download it in your browser, then run this):
  - India Data Portal → "CGWB - Changes in Depth to Water Level" (CSV, ~75 MB, all India)
  - India-WRIS → Ground Water → station-wise report (CSV)
  - cgwb.gov.in → Ground Water Level → "Recent water level data" (PDF, e.g. jan_2023_data_for_website.pdf)
Only Tamil Nadu wells are kept. Several files can be given; readings of the same well are merged
(latest reading = depth now; reading about a year earlier = change).
"""
import argparse, csv, json, os, re, ssl, sys, urllib.request
from datetime import datetime

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import states as S  # noqa: E402

OUT = os.path.join(HERE, "data", "groundwater.json")
TN_BOX = S.STATES["TN"]["bbox"]
# CGWB "recent water level data" PDFs (all India; the file name gives the month and year)
CGWB_PDFS = [
    "https://cgwb.gov.in/sites/default/files/inline-files/jan_2023_data_for_website.pdf",
    "https://cgwb.gov.in/sites/default/files/inline-files/pre-monsoon_2022_data_for_website.pdf",
]


def _ssl_context():
    """cgwb.gov.in sends an incomplete certificate chain. Browsers and Windows fill the gap
    themselves; Python doesn't. 'truststore' makes Python use the computer's own certificate
    store (same check as the browser) – verification stays ON."""
    try:
        import truststore
        return truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    except ImportError:
        print("  (tip: 'pip install truststore' lets Python check certificates like your browser does)")
        return ssl.create_default_context()


def download_cgwb(data_dir=None):
    saved = []
    ctx = _ssl_context()
    dl_dir = os.path.join(HERE, "downloads")
    os.makedirs(dl_dir, exist_ok=True)
    for url in CGWB_PDFS:
        name = url.rsplit("/", 1)[-1]
        existing = next((p for p in (
            os.path.join(data_dir, name) if data_dir else "",
            os.path.join(HERE, "data", name),
            os.path.join(dl_dir, name),
        ) if p and os.path.isfile(p) and os.path.getsize(p) > 100_000), None)
        if existing:
            print(f"Already downloaded: {existing}")
            saved.append(existing)
            continue
        dest = os.path.join(data_dir or os.path.join(HERE, "data"), name)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        print(f"Downloading {url} …")
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 PlotChoice"})
            with urllib.request.urlopen(req, timeout=180, context=ctx) as r, open(dest, "wb") as f:
                f.write(r.read())
            print(f"  saved {os.path.getsize(dest) // 1024:,} KB to {dest}")
            saved.append(dest)
        except Exception as e:  # noqa: BLE001
            print(f"  could not download ({e}). Skipping this one.")
            if "CERTIFICATE" in str(e).upper():
                print("  Fix: run  pip install truststore  and try again, or download it with PowerShell:\n"
                      f"    Invoke-WebRequest -Uri {url} -OutFile data\\{name}")
    return saved

COLS = {"lat": ["latitude", "lat"], "lon": ["longitude", "long", "lon"],
        "depth": ["currentlevel", "water level (mbgl)", "waterlevel", "water_level", "depth to water level", "datavalue", "level", "value"],
        "date": ["date", "datatime", "data_time", "observation_date", "date_of_measurement", "month"],
        "name": ["station_name", "site name", "site_name", "station", "well_name", "village name"],
        "type": ["well_type", "well site type", "station_type", "site_type", "type"],
        "state": ["state_name", "state", "state/ut"], "diff": ["level_diff", "level difference"]}


def _col(header, key):
    low = [h.strip().lower() for h in header]
    for want in COLS[key]:
        if want in low:
            return low.index(want)
    return None


def _num(s):
    try:
        return float(str(s).replace(",", "").strip())
    except ValueError:
        return None


def _date(s):
    s = (s or "").strip()[:19]
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%b-%Y", "%b %Y", "%Y-%m"):
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            pass
    return None


def in_state(lat, lon, state_name="", state="TN"):
    cfg = S.state_config(state)
    if state_name:
        return cfg["cgwb_match"] in state_name.lower()
    w, s, e, n = cfg["bbox"]
    return s <= lat <= n and w <= lon <= e


def in_tn(lat, lon, state=""):
    return in_state(lat, lon, state, "TN")


def read_csv(path, readings, default_date=None, state="TN"):
    with open(path, encoding="utf-8-sig", errors="replace", newline="") as f:
        rd = csv.reader(f)
        header = next(rd)
        c = {k: _col(header, k) for k in COLS}
        if c["lat"] is None or c["lon"] is None or c["depth"] is None:
            raise SystemExit(f"{path}: need latitude, longitude and a water level column. Columns are: {header[:20]}")
        for row in rd:
            g = lambda k: row[c[k]] if c[k] is not None and c[k] < len(row) else ""
            lat, lon, depth = _num(g("lat")), _num(g("lon")), _num(g("depth"))
            if lat is None or lon is None or depth is None or not in_state(lat, lon, g("state"), state):
                continue
            key = (round(lat, 4), round(lon, 4))
            readings.setdefault(key, {"name": g("name").strip(), "type": g("type").strip(), "obs": []})
            readings[key]["obs"].append((_date(g("date")) or default_date, depth, _num(g("diff"))))


def _pdf_row_re(state="TN"):
    st_pat = S.state_config(state)["cgwb_regex"]
    return re.compile(rf"{st_pat}\s+(?P<rest>.*?)\s(?P<lat>\d{{1,2}}\.\d{{2,7}})\s+(?P<lon>\d{{2}}\.\d{{2,7}})\s+"
                      r"(?P<type>Dug\s*Well|Bore\s*Well|Tube\s*Well|Piezometer|DW|BW|TW|PZ)\s+(?P<lvl>-?\d+\.\d+)", re.I)


PDF_ROW = _pdf_row_re("TN")


def read_pdf(path, readings, state="TN"):
    from pypdf import PdfReader
    m = re.search(r"(jan|january|mar|march|may|pre-?monsoon|aug|august|nov|november|post-?monsoon)[_\- ]*(\d{4})", os.path.basename(path), re.I)
    month = {"jan": 1, "mar": 3, "may": 5, "pre": 5, "aug": 8, "nov": 11, "pos": 11}
    when = datetime(int(m.group(2)), month.get(m.group(1)[:3].lower(), 1), 1) if m else None
    text = " ".join((p.extract_text() or "") for p in PdfReader(path).pages)
    text = re.sub(r"\s+", " ", text)
    row_re = _pdf_row_re(state)
    n = 0
    for r in row_re.finditer(text):
        lat, lon, lvl = float(r["lat"]), float(r["lon"]), float(r["lvl"])
        if not in_state(lat, lon, state=state):
            continue
        words = r["rest"].split()
        key = (round(lat, 4), round(lon, 4))
        readings.setdefault(key, {"name": " ".join(words[-2:]), "type": r["type"], "obs": []})
        readings[key]["obs"].append((when, lvl, None))
        n += 1
    print(f"  {os.path.basename(path)}: {n} {S.state_config(state)['name']} readings{'' if when else ' (no date in the file name)'}")


def summarise(readings, source_names):
    wells = []
    for (lat, lon), w in readings.items():
        obs = sorted(w["obs"], key=lambda o: o[0] or datetime.min)
        last_d, last_v, last_diff = obs[-1]
        change, note = None, ""
        if last_d:
            year_ago = [o for o in obs if o[0] and 300 <= (last_d - o[0]).days <= 430]
            if year_ago:
                change, note = round(last_v - year_ago[-1][1], 2), "vs a year earlier"
        if change is None and last_diff is not None:
            change, note = round(last_diff, 2), "as published by CGWB"
        wells.append({"lat": lat, "lon": lon, "name": w["name"], "type": w["type"], "depth_m": round(last_v, 2),
                      "date": last_d.strftime("%Y-%m-%d") if last_d else "", "change_m": change, "change_note": note,
                      "readings": len(obs)})
    return {"source": "Central Ground Water Board observation wells (" + ", ".join(source_names) + ")", "wells": wells}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="*", help="CSV or PDF files")
    ap.add_argument("--download", action="store_true", help="download the CGWB PDFs")
    S.add_state_args(ap)
    a = ap.parse_args()
    state = S.resolve_state(a.state)
    data_dir = S.resolve_data_dir(HERE, state, a.data_dir)
    out_path = os.path.join(data_dir, "groundwater.json")
    os.makedirs(data_dir, exist_ok=True)

    files = list(a.files)
    if a.download:
        files = download_cgwb(data_dir)
        if not files:
            raise SystemExit("Could not download any CGWB file. Check the internet connection, or save the PDF "
                             "in your browser (Ctrl+S) and pass its path.")
    if not files:
        print(__doc__)
        return 1
    readings = {}
    missing = [p for p in files if not os.path.isfile(p)]
    if missing:
        for p in missing:
            folder = os.path.dirname(os.path.abspath(p))
            near = [f for f in (os.listdir(folder) if os.path.isdir(folder) else [])
                    if f.lower().endswith((".pdf", ".csv")) and any(w in f.lower() for w in ("water", "level", "cgwb", "ground"))]
            print(f"File not found: {p}")
            if near:
                print("  Files in that folder that look like it: " + ", ".join(near[:8]))
        print('If the name has spaces or brackets, put the whole path in quotes: "C:\\path\\file (1).pdf"')
        return 1
    for p in files:
        print(f"Reading {p}…")
        if p.lower().endswith(".pdf"):
            read_pdf(p, readings, state=state)
        else:
            read_csv(p, readings, state=state)
    out = summarise(readings, [os.path.basename(p) for p in files])
    if not out["wells"]:
        raise SystemExit(f"No {S.state_config(state)['name']} wells found in these files.")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out, f)
    print(f"Wrote {len(out['wells']):,} {S.state_config(state)['name']} wells to {out_path}. Restart the map server.")
    return 0


if __name__ == "__main__":
    sys.exit(main())