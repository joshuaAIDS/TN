# backend/data

This folder is **not in git** (except this file and `road_notifications.json`). It is generated.
On a new machine (for example a fresh EC2 instance) run, from `backend/`:

```bash
python tools/build_all.py            # builds whatever is missing, then runs check_setup
python tools/build_all.py --list     # what exists / what is missing
```

Re-running is safe: steps whose output exists are skipped (`--force` rebuilds).

| File(s) | Made by | Needs | Time / size |
| --- | --- | --- | --- |
| `districts/`, `villages_index.json`, `names.json`, `highways.geojson` | `tools/build_statewide.py` | internet (GitHub: ramSeraph/indian_cadastrals, planemad/india-local-government-directory, datta07/INDIAN-SHAPEFILES) | 1-2 h, ~3 GB disk, ~850 MB download |
| `water_bodies.geojson`, `burial_grounds.geojson`, `power_lines.geojson`, `amenities.geojson` | `tools/build_osm_from_pbf.py` (or `--overpass`: `build_water.py` + `build_osm_layers.py`) | Geofabrik `southern-zone-latest.osm.pbf` (~530 MB), `pip install osmium` | 10-30 min |
| `osm_zones.geojson` (railway tracks and land, aerodromes, quarries, defence land) | `tools/build_osm_from_pbf.py` only (not the `--overpass` path) | the same PBF | same run |
| `flood/` (the downloaded KML and `chennai_flood_hazard.geojson`) | `tools/build_flood_hazard.py` | data.opencity.in "Chennai Flood Hazard Zones Map" (licence listed as public domain). The portal's browser check can refuse scripts: then download the KML in a browser and run with `--from FILE` | ~1 min, ~40 MB |
| `groundwater.json` (+ the two CGWB PDFs it downloads here) | `tools/build_groundwater.py --download` | cgwb.gov.in | ~1 min |
| `tasmac_shops.json` | `tools/build_tasmac.py` (opt-in: `build_all.py --tasmac`) | TASMAC portal; read the terms in `docs/tasmac_findings.md` first | ~2 min |
| `road_notifications.json` | **by hand**, one gazette at a time: `tools/extract_gazette.py` (AI key) | gazette PDF | kept in git |

Notes
- The sources are third-party and change over time: a rebuild next year can differ from today's data
  (the API snapshot tests in `tests/baseline/` describe one specific build).
- Lost data is never a code problem: delete the file and run `build_all.py`.
- `MAX_DISTRICTS` (default 3) is how many districts the server keeps in memory.
