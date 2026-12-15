"""Build every OpenStreetMap layer for PlotChoice from a downloaded .osm.pbf file – no Overpass servers.

  1. Download South India from Geofabrik (about 530 MB, updated daily):
       https://download.geofabrik.de/asia/india/southern-zone-latest.osm.pbf
  2. pip install osmium
  3. python tools/build_osm_from_pbf.py C:\\Users\\you\\Downloads\\southern-zone-latest.osm.pbf

Options:
  --all          keep the whole of Tamil Nadu (default: only the districts loaded on the map)
  --low-memory   keep node positions in a temporary file instead of RAM (slower, for 8 GB laptops)

Writes the same files the Overpass tools write, so nothing else changes:
  data/amenities.geojson      schools, colleges, hospitals, clinics, bus stands, railway / metro stations,
                              airports, IT parks, rail & metro lines, industrial areas, landfills, NH intersections
  data/water_bodies.geojson   lakes, tanks, ponds, reservoirs, wetlands, rivers, canals
  data/burial_grounds.geojson cemeteries, burial grounds, crematoria
  data/power_lines.geojson    power lines and towers
  data/osm_zones.geojson      railway tracks and railway land, aerodromes, quarries, defence land
Re-run monthly with a fresh download to stay current. Takes about 10–30 minutes.
"""
import argparse
import json
import os
import sys
import time

import shapely
from shapely import wkb as shp_wkb
from shapely.errors import ShapelyError
from shapely.geometry import mapping

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import states as S  # noqa: E402
from build_osm_layers import AREA_CATS, _category, _kv, nh_intersections   # noqa: E402
from build_water import DATA, KINDS, district_boxes                         # noqa: E402

try:
    import osmium
except ImportError:
    raise SystemExit("Install the OpenStreetMap reader first:  python -m pip install osmium")

TN_BOX = S.STATES["TN"]["bbox"]
GEOMETRY_ERRORS = (RuntimeError, ValueError, ShapelyError)       # osmium InvalidLocationError is a RuntimeError
LINE_CATS = {"rail_line", "metro_line"}
RAIL_LABELS = {"rail": "railway line", "light_rail": "light rail line", "subway": "metro line",
               "narrow_gauge": "narrow-gauge line", "monorail": "monorail line"}
MILITARY_AREAS = {"airfield", "barracks", "base", "naval_base", "training_area", "range"}


def _water_kind(t):
    return KINDS.get(t.get("water") or t.get("waterway") or t.get("landuse") or t.get("natural"), "water body")


def _is_water_area(t):
    return t.get("natural") in ("water", "wetland") or t.get("landuse") in ("reservoir", "basin")


def _is_burial(t):
    return t.get("landuse") == "cemetery" or t.get("amenity") in ("grave_yard", "crematorium")


def _rail_label(t):
    """What a railway way is for the railway check, or None when it is no track (platform, abandoned line ...)."""
    r = t.get("railway")
    building = r == "construction"
    if building:
        r = t.get("construction")
    if r not in RAIL_LABELS:
        return None
    siding = r == "rail" and t.get("service") in ("siding", "yard", "spur", "crossover")
    label = "siding / yard track" if siding else RAIL_LABELS[r]
    return label + (" under construction" if building else "") + (" (in tunnel)" if t.get("tunnel", "no") != "no" else "")


def _zone_areas(t):
    """(kind, label) pairs for an area used by the zone checks; a military airfield is both kinds."""
    out = []
    military = t.get("landuse") == "military" or t.get("military") in MILITARY_AREAS
    if t.get("landuse") == "railway":
        out.append(("railway_land", "railway land"))
    if t.get("aeroway") == "aerodrome":
        civil = t.get("iata") or "airport" in (t.get("name") or "").lower()
        out.append(("aerodrome", "military airfield" if military or t.get("aerodrome:type") == "military"
                    else "airport" if civil else "airstrip"))
    if t.get("landuse") == "quarry":
        out.append(("quarry", "quarry"))
    if military:
        out.append(("military", "defence land"))
    return out


class Collector(osmium.SimpleHandler):
    def __init__(self, boxes):
        super().__init__()
        self.boxes = boxes                    # [(w, s, e, n)]
        self.wkb = osmium.geom.WKBFactory()
        self.out = {"amenities": [], "water": [], "burial": [], "power": [], "zones": []}
        self.n = 0
        self.t0 = time.time()

    def _inside(self, g):
        b = g.bounds
        return any(b[2] >= w and b[0] <= e and b[3] >= s and b[1] <= n for w, s, e, n in self.boxes)

    def _add(self, layer, g, props):
        if g is None or g.is_empty or not self._inside(g):
            return
        g = shapely.set_precision(shapely.make_valid(g), 1e-6)
        self.out[layer].append({"type": "Feature", "geometry": mapping(g), "properties": props})

    def _tick(self):
        self.n += 1
        if self.n % 2_000_000 == 0:
            print(f"  … {self.n / 1e6:.0f} M objects read ({time.time() - self.t0:.0f} s); kept "
                  + ", ".join(f"{k} {len(v):,}" for k, v in self.out.items()), flush=True)

    def node(self, n):
        self._tick()
        if not n.tags:
            return
        t = dict(n.tags)
        lon, lat = n.location.lon, n.location.lat
        if not any(w <= lon <= e and s <= lat <= nn for w, s, e, nn in self.boxes):
            return
        g = shapely.Point(lon, lat)
        cat = _category(t)
        if cat and cat not in LINE_CATS:
            self._add("amenities", g, {"cat": cat, "name": t.get("name:en") or t.get("name", ""), "osm": f"node/{n.id}"})
        if t.get("power") == "tower":
            self._add("power", g, {"kind": "tower", "kv": 0, "name": "", "osm": f"node/{n.id}"})
        if t.get("amenity") in ("grave_yard", "crematorium"):
            self._add("burial", g, {"kind": "crematorium" if t.get("amenity") == "crematorium" else "burial ground",
                                    "name": t.get("name:en") or t.get("name", ""), "osm": f"node/{n.id}"})

    def way(self, w):
        """Lines only; closed ways and multipolygons arrive through area()."""
        self._tick()
        t = dict(w.tags)
        rail = _rail_label(t)
        nearby_rail = (t.get("railway") == "rail" and t.get("usage") in ("main", "branch")) or t.get("railway") == "subway"
        wanted = (t.get("waterway") in ("river", "canal", "stream", "drain")
                  or t.get("power") in ("line", "minor_line")
                  or (t.get("power") == "cable" and t.get("location") != "underground")
                  or rail)
        if not wanted:
            return
        try:
            g = shp_wkb.loads(self.wkb.create_linestring(w), hex=True)
        except GEOMETRY_ERRORS:
            return
        name = t.get("name:en") or t.get("name", "")
        if rail:
            self._add("zones", g, {"kind": "rail", "label": rail, "name": name, "osm": f"way/{w.id}"})
        if t.get("waterway"):
            self._add("water", g, {"name": name, "kind": _water_kind(t), "osm": f"way/{w.id}"})
        elif t.get("power"):
            kv = _kv(t.get("voltage"))
            self._add("power", g, {"kind": "line" if t.get("power") == "line" else "minor line", "kv": kv,
                                   "name": t.get("name") or t.get("operator") or "", "osm": f"way/{w.id}"})
        elif nearby_rail:
            self._add("amenities", g, {"cat": "metro_line" if t.get("railway") == "subway" else "rail_line",
                                       "name": name, "osm": f"way/{w.id}"})

    def area(self, a):
        t = dict(a.tags)
        cat = _category(t)
        water, burial, zones = _is_water_area(t), _is_burial(t), _zone_areas(t)
        if not (cat or water or burial or zones):
            return
        try:
            g = shp_wkb.loads(self.wkb.create_multipolygon(a), hex=True)
        except GEOMETRY_ERRORS:
            return
        oid = f"{'way' if a.from_way() else 'relation'}/{a.orig_id()}"
        name = t.get("name:en") or t.get("name", "")
        if cat and cat not in LINE_CATS:
            self._add("amenities", g if cat in AREA_CATS else g.representative_point(), {"cat": cat, "name": name, "osm": oid})
        if water:
            self._add("water", g, {"name": name, "kind": _water_kind(t), "osm": oid})
        if burial:
            self._add("burial", g, {"kind": "crematorium" if t.get("amenity") == "crematorium" else "burial ground",
                                    "name": name, "osm": oid})
        for kind, label in zones:
            self._add("zones", g, {"kind": kind, "label": label, "name": name, "osm": oid})


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pbf", help="the downloaded .osm.pbf file (e.g. southern-zone-latest.osm.pbf)")
    ap.add_argument("--all", action="store_true", help="keep the whole state, not only the loaded districts")
    ap.add_argument("--low-memory", action="store_true", help="node positions on disk instead of RAM")
    S.add_state_args(ap)
    a = ap.parse_args()
    if not os.path.isfile(a.pbf):
        raise SystemExit(f"File not found: {a.pbf}")

    state = S.resolve_state(a.state)
    cfg = S.state_config(state)
    state_box = cfg["bbox"]
    data_dir = S.resolve_data_dir(HERE, state, a.data_dir)
    os.makedirs(data_dir, exist_ok=True)

    boxes = [state_box] if a.all else [tuple(b) for b in district_boxes(data_dir).values()]
    scope = f"all of {cfg['name']}" if a.all else f"{len(boxes)} loaded district(s)"
    print(f"Reading {a.pbf} ({os.path.getsize(a.pbf) / 1e6:.0f} MB) for {scope} – this takes 10–30 minutes…", flush=True)
    # Airports and aerodromes are few and often outside a district box, so they are kept statewide:
    # read the whole state, then drop everything else outside the loaded districts.
    h = Collector(boxes + ([] if a.all else [state_box]))
    idx = f"sparse_file_array,{os.path.join(data_dir, '_osm_nodes.idx')}" if a.low_memory else "flex_mem"
    t0 = time.time()
    h.apply_file(a.pbf, locations=True, idx=idx)
    if a.low_memory:
        try:
            os.remove(os.path.join(data_dir, "_osm_nodes.idx"))
        except OSError:
            pass
    print(f"Read in {time.time() - t0:.0f} s.", flush=True)

    def in_districts(ft):
        b = shapely.geometry.shape(ft["geometry"]).bounds
        return any(b[2] >= w and b[0] <= e and b[3] >= s and b[1] <= n for w, s, e, n in boxes)

    def statewide(k, p):
        return (k == "amenities" and p.get("cat") == "airport") or (k == "zones" and p.get("kind") == "aerodrome")

    outlines_path = os.path.join(data_dir, "districts", "outlines.geojson")
    if not a.all:
        h.out = {k: [ft for ft in v if statewide(k, ft["properties"]) or in_districts(ft)] for k, v in h.out.items()}
    elif os.path.isfile(outlines_path):
        # State bounding rectangles for crescent states (like AP) also span neighbouring states' metros.
        feats = json.load(open(outlines_path, encoding="utf-8")).get("features", [])
        if feats:
            border = shapely.union_all([shapely.geometry.shape(f["geometry"]) for f in feats]).buffer(0.05)
            shapely.prepare(border)
            h.out = {
                k: [ft for ft in v if statewide(k, ft["properties"]) or border.intersects(shapely.geometry.shape(ft["geometry"]))]
                for k, v in h.out.items()
            }

    date = time.strftime("%Y-%m-%d", time.localtime(os.path.getmtime(a.pbf)))
    src = f"OpenStreetMap contributors (ODbL) – {os.path.basename(a.pbf)} ({date})"
    files = {"amenities": ("amenities.geojson", h.out["amenities"] + nh_intersections(data_dir)),
             "water": ("water_bodies.geojson", h.out["water"]),
             "burial": ("burial_grounds.geojson", h.out["burial"]),
             "power": ("power_lines.geojson", h.out["power"]),
             "zones": ("osm_zones.geojson", h.out["zones"])}
    for key, (name, feats) in files.items():
        with open(os.path.join(data_dir, name), "w", encoding="utf-8") as f:
            json.dump({"type": "FeatureCollection", "features": feats, "source": src, "date": date}, f,
                      ensure_ascii=False)
        extra = ""
        if key == "amenities":
            counts = {}
            for ft in feats:
                counts[ft["properties"]["cat"]] = counts.get(ft["properties"]["cat"], 0) + 1
            extra = " (" + ", ".join(f"{k} {v:,}" for k, v in sorted(counts.items())) + ")"
        print(f"Wrote {len(feats):,} features to {os.path.relpath(os.path.join(data_dir, name), HERE)}{extra}")
    print("Done. Restart the map server.")


if __name__ == "__main__":
    main()
