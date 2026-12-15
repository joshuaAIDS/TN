"""Add (or choose) Tamil Nadu districts for the map – one command, Windows-friendly.

  python tools/add_district.py --list                      # show all 38 districts
  python tools/add_district.py Coimbatore Madurai          # ADD these to what's loaded
  python tools/add_district.py --only Chennai              # load ONLY these
  python tools/add_district.py 569 578                     # LGD district codes work too

First run downloads ~850 MB once into the downloads/ folder (re-used next time):
  - TNGIS cadastral snapshot   (DataMeet / ramSeraph indian_cadastrals, ~740 MB)
  - LGD village directory      (planemad/india-local-government-directory, ~10 MB)
  - National highway lines     (datta07/INDIAN-SHAPEFILES, ~100 MB)
Then rebuilds data/ (parcels, village outlines, names, highways). Restart server.py after.
Each district is ~100-250k parcels; a laptop handles about 3-5 districts in memory.
"""
import argparse, csv, difflib, json, os, subprocess, sys, time, urllib.request, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
import states as S  # noqa: E402

DATA = os.path.join(ROOT, "data")
DL = os.path.join(ROOT, "downloads")
SOURCES = {
    "parcels": (S.STATES["TN"]["cadastral_url"], S.STATES["TN"]["cadastral_file"]),
    "lgd": ("https://raw.githubusercontent.com/planemad/india-local-government-directory/master/village-directory.csv.zip",
            "village-directory.csv.zip"),
    "highways": ("https://raw.githubusercontent.com/datta07/INDIAN-SHAPEFILES/master/INDIA/INDIA_NATIONAL_HIGHWAY.geojson",
                 "INDIA_NATIONAL_HIGHWAY.geojson"),
}
COLUMNS = ["lgd_district_code", "lgd_taluk_code", "lgd_village_code",
           "district_code", "taluk_code", "village_code",   # revenue codes (TN eservices / AP dmv_code)
           "survey_number", "sub_division", "is_fmb", "geometry"]
WARN_PARCELS = 700_000  # ~3 MB of server RAM per 1,000 parcels


def download(key, state="TN"):
    if key == "parcels":
        cfg = S.state_config(state)
        url, name = cfg["cadastral_url"], cfg["cadastral_file"]
    else:
        url, name = SOURCES[key]
    os.makedirs(DL, exist_ok=True)
    path = os.path.join(DL, name)
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    tmp = path + ".part"
    print(f"Downloading {name} …")
    req = urllib.request.Request(url, headers={"User-Agent": "plotchoice-demo"})
    with urllib.request.urlopen(req, timeout=60) as r, open(tmp, "wb") as f:
        total = int(r.headers.get("Content-Length") or 0)
        done, last = 0, 0.0
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            f.write(chunk)
            done += len(chunk)
            if time.time() - last > 1:
                pct = f"{100 * done / total:5.1f}%" if total else ""
                print(f"\r  {done / 1e6:7.1f} MB {pct}", end="", flush=True)
                last = time.time()
    os.replace(tmp, path)
    print(f"\r  {done / 1e6:7.1f} MB done        ")
    return path


def lgd_csv():
    out = os.path.join(DL, "village-directory.csv")
    if not os.path.exists(out):
        with zipfile.ZipFile(download("lgd")) as z:
            member = next(n for n in z.namelist() if n.endswith(".csv"))
            with z.open(member) as src, open(out, "wb") as dst:
                dst.write(src.read())
    return out


def state_districts(csv_path, state="TN"):
    want = S.state_config(state)["lgd_state"]
    d = {}
    with open(csv_path, newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["State Name(In English)"].strip().upper() == want:
                d[r["District code"]] = r["District Name(In English)"].strip().title()
    return d


def tn_districts(csv_path):
    return state_districts(csv_path, "TN")


def parcel_source(state="TN", data_dir=None, lgd_path=None):
    st = S.resolve_state(state)
    raw = download("parcels", st)
    if st == "TN":
        return raw
    sys.path.insert(0, HERE)
    import ap_cadastrals
    ddir = S.resolve_data_dir(ROOT, st, data_dir)
    out = os.path.join(DL, "APSAC_AP_Normalized.parquet")
    override = os.path.join(ddir, "village_names_override.json")
    return ap_cadastrals.prepare_ap_parquet(raw, lgd_path or lgd_csv(), out, override)


def resolve(tokens, districts):
    by_name = {v.lower(): k for k, v in districts.items()}
    codes = []
    for t in tokens:
        t0 = t.strip()
        if t0 in districts:
            codes.append(t0); continue
        if t0.lower() in by_name:
            codes.append(by_name[t0.lower()]); continue
        m = difflib.get_close_matches(t0.lower(), by_name.keys(), n=1, cutoff=0.6)
        if not m:
            sys.exit(f"Unknown district '{t0}'. Run with --list to see names.")
        print(f"  '{t0}' -> {districts[by_name[m[0]]]}")
        codes.append(by_name[m[0]])
    return list(dict.fromkeys(codes))


def loaded_codes(data_dir=DATA):
    p = os.path.join(data_dir, "names.json")
    if not os.path.exists(p):
        return []
    raw = open(p, "rb").read()
    try:
        names = json.loads(raw.decode("utf-8"))
    except UnicodeDecodeError:          # file saved in the Windows code page - read it anyway
        names = json.loads(raw.decode("cp1252"))
    return list(names.get("district", {}).keys())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("districts", nargs="*", help="district names or LGD codes")
    ap.add_argument("--list", action="store_true", help="list all districts for the selected state")
    ap.add_argument("--only", action="store_true", help="replace what's loaded instead of adding")
    S.add_state_args(ap)
    a = ap.parse_args()

    state = S.resolve_state(a.state)
    data_dir = S.resolve_data_dir(ROOT, state, a.data_dir)
    os.makedirs(data_dir, exist_ok=True)
    lgd = lgd_csv()
    districts = state_districts(lgd, state)
    current = loaded_codes(data_dir)
    if a.list or not a.districts:
        print(f"State: {S.state_config(state)['name']} ({state})  ->  {data_dir}")
        print(f"{'LGD':>4}  District                     {'(loaded)'}")
        for code, name in sorted(districts.items(), key=lambda x: x[1]):
            print(f"{code:>4}  {name:28s} {'✓' if code in current else ''}")
        if not a.districts:
            ex = "Guntur Krishna" if state == "AP" else "Coimbatore Madurai"
            flag = f" --state {state}" if state != "TN" else ""
            print(f"\nExample: python tools/add_district.py{flag} {ex}")
        return

    want = resolve(a.districts, districts)
    codes = want if a.only else list(dict.fromkeys(current + want))
    print("Building for:", ", ".join(districts.get(c, c) for c in codes))

    import pyarrow.parquet as pq
    src = parcel_source(state, data_dir, lgd)
    t = pq.read_table(src, columns=COLUMNS, filters=[("lgd_district_code", "in", codes)])
    print(f"  {t.num_rows:,} parcels selected")
    if t.num_rows == 0:
        sys.exit("No parcels found for those districts.")
    if t.num_rows > WARN_PARCELS:
        print(f"  ⚠ {t.num_rows:,} parcels – server.py will need about {t.num_rows * 3.2 / 1e6:.1f} GB of RAM. Consider fewer districts.")
    sel = os.path.join(DL, f"_selected_{state}.parquet")
    pq.write_table(t, sel)
    del t

    py = sys.executable
    env = {**os.environ, "PLOTCHOICE_STATE": state, "PLOTCHOICE_DATA": data_dir}
    subprocess.run([py, os.path.join(HERE, "build_demo_data.py"), sel, lgd, data_dir, state], check=True, env=env)
    subprocess.run([py, os.path.join(HERE, "build_roads.py"), download("highways", state), data_dir], check=True, env=env)
    os.remove(sel)
    if not os.path.exists(os.path.join(data_dir, "road_notifications.json")):
        json.dump({"rows": []}, open(os.path.join(data_dir, "road_notifications.json"), "w"))
    print(f"\nDone. Restart the map:  python server.py --state {state}")


if __name__ == "__main__":
    main()