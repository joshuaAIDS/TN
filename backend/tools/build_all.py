"""Build every generated data file for PlotChoice, in the right order, skipping what already exists.

For developers / servers (e.g. a fresh EC2 machine). The data is NOT in git; this creates it.

  python tools/build_all.py                  # build whatever is missing, then run check_setup
  python tools/build_all.py --list           # what exists / what is missing, no changes
  python tools/build_all.py --dry-run        # show the commands that would run
  python tools/build_all.py --only osm       # just one step (statewide | osm | groundwater | flood | soil | tasmac)
  python tools/build_all.py --skip osm       # everything except these
  python tools/build_all.py --force          # rebuild even if the output is already there
  python tools/build_all.py --tasmac         # also build the TASMAC shop list (off by default: read the terms
                                             #   in docs/tasmac_findings.md first)
  python tools/build_all.py --overpass       # OpenStreetMap layers from the public Overpass servers instead of the
                                             #   ~530 MB Geofabrik download (slower, can be rate-limited)
  python tools/build_all.py --low-memory     # OSM step keeps node positions on disk (for machines under 8 GB)

Steps (in order) and what they need:
  statewide    all 38 districts: parcels, villages, names, highways     1-2 hours, ~3 GB disk, downloads ~850 MB
  osm          water, burial grounds, power lines, amenities,           10-30 minutes, downloads ~530 MB, needs `pip install osmium`
               railways, aerodromes, quarries, defence land
  groundwater  CGWB observation wells                                   a minute, downloads two PDFs
  flood        Chennai flood hazard zones (OpenCity)                    a minute, downloads ~40 MB; when the portal's
                                                                        browser check refuses it, the step says how to
                                                                        download it by hand and the build goes on
  soil         SoilGrids soil type and texture (ISRIC, CC BY 4.0)       about a minute, downloads ~10 MB
  tasmac       TASMAC shops (opt-in)                                    ~2 minutes

NOT built here (kept in git because it is curated by hand): data/road_notifications.json
(made one gazette at a time with tools/extract_gazette.py, needs an AI key).
"""
import argparse
import os
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)                       # backend/
sys.path.insert(0, ROOT)
import states as S  # noqa: E402

DATA = os.path.join(ROOT, "data")
DL = os.path.join(ROOT, "downloads")
PBF_URL = "https://download.geofabrik.de/asia/india/southern-zone-latest.osm.pbf"
PBF = os.path.join(DL, "southern-zone-latest.osm.pbf")
ENV = {**os.environ, "PYTHONUTF8": "1"}


def steps_for(state="TN"):
    soil = S.state_config(state)["soil_file"]
    return {
        "statewide": ["districts/index.json", "villages_index.json", "names.json", "highways.geojson"],
        "osm": ["water_bodies.geojson", "burial_grounds.geojson", "power_lines.geojson", "amenities.geojson",
                "osm_zones.geojson"],
        "groundwater": ["groundwater.json"],
        "flood": ["flood/chennai_flood_hazard.geojson"],
        "soil": [f"soil/{soil}"],
        "tasmac": ["tasmac_shops.json"],
    }


STEPS = steps_for("TN")


def missing(step, data_dir=DATA, steps=STEPS):
    return [f for f in steps[step] if not os.path.exists(os.path.join(data_dir, f))]


def run(*cmd, env=ENV):
    print("  $", " ".join(os.path.relpath(c, ROOT) if os.path.isabs(c) and c.startswith(ROOT) else c for c in cmd), flush=True)
    subprocess.run([sys.executable, *cmd], cwd=ROOT, env=env, check=True)


def download_pbf():
    if os.path.exists(PBF):
        print(f"  using the existing download {os.path.relpath(PBF, ROOT)}")
        return
    os.makedirs(DL, exist_ok=True)
    part, last = PBF + ".part", [-1]

    def hook(blocks, size, total):
        pct = int(blocks * size * 100 / total) if total > 0 else 0
        if pct // 10 != last[0]:
            last[0] = pct // 10
            print(f"  downloading southern-zone-latest.osm.pbf ... {pct}%", flush=True)
    print(f"  downloading {PBF_URL}")
    urllib.request.urlretrieve(PBF_URL, part, hook)
    os.replace(part, PBF)                          # only a complete file ever gets the real name


def ensure_osmium():
    try:
        import osmium  # noqa: F401
    except ImportError:
        print("  installing osmium (pip install osmium) ...", flush=True)
        subprocess.run([sys.executable, "-m", "pip", "install", "osmium"], check=True)


def _state_flags(a):
    flags = ["--state", S.resolve_state(a.state)]
    if a.data_dir:
        flags += ["--data-dir", a.data_dir]
    return flags


def do_statewide(a, env=ENV):
    run("tools/build_statewide.py", *_state_flags(a), *(["--rebuild"] if a.force else []), env=env)


def do_osm(a, env=ENV):
    if a.overpass:                                 # slower; public servers may rate-limit
        run("tools/build_water.py", *_state_flags(a), env=env)
        run("tools/build_osm_layers.py", *_state_flags(a), env=env)
        return
    download_pbf()
    ensure_osmium()
    run("tools/build_osm_from_pbf.py", PBF, "--all", *_state_flags(a), *(["--low-memory"] if a.low_memory else []), env=env)


def do_groundwater(a, env=ENV):
    run("tools/build_groundwater.py", "--download", *_state_flags(a), env=env)


def do_flood(a, env=ENV):
    try:
        run("tools/build_flood_hazard.py", env=env)
    except subprocess.CalledProcessError as e:
        if e.returncode != 2:                      # 2: the portal refused a script; the tool printed the manual step
            raise


def do_soil(a, env=ENV):
    run("tools/build_soil.py", *_state_flags(a), env=env)


def do_tasmac(a, env=ENV):
    run("tools/build_tasmac.py", *(["--refresh"] if a.force else []), env=env)


DO = {"statewide": do_statewide, "osm": do_osm, "groundwater": do_groundwater, "flood": do_flood, "soil": do_soil, "tasmac": do_tasmac}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--list", action="store_true", help="show what exists and what is missing, change nothing")
    ap.add_argument("--dry-run", action="store_true", help="show which steps would run, change nothing")
    ap.add_argument("--only", nargs="+", choices=list(STEPS), help="run only these steps")
    ap.add_argument("--skip", nargs="+", choices=list(STEPS), default=[], help="leave these steps out")
    ap.add_argument("--force", action="store_true", help="rebuild even when the output already exists")
    ap.add_argument("--tasmac", action="store_true", help="also build the TASMAC shop list (opt-in)")
    ap.add_argument("--overpass", action="store_true", help="OSM layers from Overpass instead of the Geofabrik file")
    ap.add_argument("--low-memory", action="store_true", help="OSM step: keep node positions on disk")
    ap.add_argument("--no-check", action="store_true", help="do not run check_setup.py at the end")
    S.add_state_args(ap)
    a = ap.parse_args()

    state = S.resolve_state(a.state)
    data_dir = S.resolve_data_dir(ROOT, state, a.data_dir)
    steps = steps_for(state)
    env = {**ENV, "PLOTCHOICE_STATE": state, "PLOTCHOICE_DATA": data_dir}

    tn_only = {"tasmac"} if state == "TN" else {"tasmac", "flood"}
    wanted = a.only or [s for s in steps if s not in tn_only or (s == "tasmac" and a.tasmac)]
    wanted = [s for s in wanted if s not in a.skip]

    print(f"state: {S.state_config(state)['name']} ({state})  ·  data folder: {data_dir}")
    for s in steps:
        gap = missing(s, data_dir, steps)
        note = "complete" if not gap else "missing: " + ", ".join(gap)
        tag = "" if s in wanted else "   (not selected)"
        print(f"  {s:12} {note}{tag}")
    print("  road_notifications.json is curated by hand and lives in git: "
          + ("present" if os.path.exists(os.path.join(data_dir, "road_notifications.json")) else "not created yet"))
    if a.list:
        return 0

    plan = [s for s in wanted if a.force or missing(s, data_dir, steps)]
    if not plan:
        print("\nNothing to build.")
    for s in plan:
        print(f"\n== {s}{'  [dry run]' if a.dry_run else ''}")
        if a.dry_run:
            continue
        t0 = time.time()
        try:
            DO[s](a, env=env)
        except (subprocess.CalledProcessError, OSError) as e:
            print(f"!! step '{s}' failed: {e}\n   fix the cause and run the same command again: finished steps are skipped.")
            return 1
        left = missing(s, data_dir, steps)
        print(f"== {s} done in {(time.time() - t0) / 60:.1f} min" + (f"  (still missing: {', '.join(left)})" if left else ""))
    if not a.dry_run and not a.no_check:
        print("\n== check_setup")
        subprocess.run([sys.executable, "tools/check_setup.py", *_state_flags(a)], cwd=ROOT, env=env)
    return 0


if __name__ == "__main__":
    sys.exit(main())
