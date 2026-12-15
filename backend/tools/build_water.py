"""Build data/water_bodies.geojson for the districts loaded in PlotChoice.

  python tools/build_water.py                      # from OpenStreetMap (Overpass API), needs internet
  python tools/build_water.py --from tngis.geojson # use a water bodies layer you already have
                                                   # (e.g. TNGIS / TN-WRIMS export, GeoJSON in lon/lat)

OpenStreetMap has most tanks (eri), ponds (kulam), lakes, reservoirs, rivers and canals,
but small or dry tanks can be missing. The TNGIS water bodies layer is the official one;
use --from when TNGIS / TNeGA share it.
"""
import argparse, json, os, re, ssl, sys, time, urllib.parse, urllib.request

import pyarrow.parquet as pq
import shapely
from shapely.errors import ShapelyError
from shapely.geometry import LineString, Polygon, mapping, shape
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import states as S  # noqa: E402

DATA = S.resolve_data_dir(HERE)
OUT = os.path.join(DATA, "water_bodies.geojson")

KINDS = {"reservoir": "reservoir", "lake": "lake", "pond": "pond / kulam", "basin": "tank / basin",
         "river": "river", "canal": "canal", "stream": "stream / odai", "drain": "drain / channel",
         "oxbow": "lake", "lagoon": "lagoon", "wetland": "wetland"}
GEOMETRY_ERRORS = (KeyError, TypeError, ValueError, ShapelyError)       # a malformed Overpass element is skipped


def relation_outline(el):
    """Union of the closed outer rings of an Overpass multipolygon relation, or None."""
    outers = [Polygon([(p["lon"], p["lat"]) for p in m["geometry"]]) for m in el.get("members", [])
              if m.get("role") == "outer" and len(m.get("geometry", [])) >= 4 and m["geometry"][0] == m["geometry"][-1]]
    return unary_union(outers) if outers else None


def district_boxes(data_dir=DATA):
    """One bounding box per loaded district (keeps each Overpass request small)."""
    p_path = os.path.join(data_dir, "parcels.parquet")
    if os.path.exists(p_path):
        t = pq.read_table(p_path, columns=["lgd_district_code", "geometry"])
        codes = t.column("lgd_district_code").to_pylist()
        geoms = shapely.from_wkb(t.column("geometry").to_pylist())
        boxes = {}
        for c, g in zip(codes, geoms):
            b = g.bounds
            o = boxes.get(c)
            boxes[c] = b if not o else (min(o[0], b[0]), min(o[1], b[1]), max(o[2], b[2]), max(o[3], b[3]))
        return boxes
    idx_path = os.path.join(data_dir, "districts", "index.json")
    if os.path.exists(idx_path):
        idx = json.load(open(idx_path, encoding="utf-8"))["districts"]
        return {d["code"]: tuple(d["bbox"]) for d in idx if d.get("bbox")}
    raise FileNotFoundError(f"No parcels.parquet or districts/index.json in {data_dir}")


WATER_QUERY = """
  way["natural"="water"]({bb}); relation["natural"="water"]({bb});
  way["landuse"="reservoir"]({bb}); way["landuse"="basin"]({bb});
  way["natural"="wetland"]({bb});
  way["waterway"~"^(river|canal|stream|drain)$"]({bb});"""


def overpass(bbox):
    return overpass_query(WATER_QUERY, bbox)


# Public Overpass servers, tried in turn (set OVERPASS_URL to put your own first)
SERVERS = [u for u in [os.environ.get("OVERPASS_URL", ""),
                       "https://overpass-api.de/api/interpreter",
                       "https://overpass.kumi.systems/api/interpreter",
                       "https://overpass.private.coffee/api/interpreter"] if u]


def _ctx():
    try:                                    # check certificates with the computer's own store, like the browser
        import truststore
        return truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    except ImportError:
        return ssl.create_default_context()


def _ask(body, bbox):
    """One request for one box, trying each server once. Returns elements, or None if all failed."""
    w, s, e, n = bbox
    q = "[out:json][timeout:180];\n(" + body.replace("{bb}", f"{s},{w},{n},{e}") + "\n);\nout geom;"
    data = urllib.parse.urlencode({"data": q}).encode()
    for url in SERVERS:
        req = urllib.request.Request(url, data=data, headers={"User-Agent": "PlotChoice-osm-builder"})
        try:
            with urllib.request.urlopen(req, timeout=240, context=_ctx()) as r:
                res = json.load(r)
            # A heavy query can come back "OK" but empty, with a note like
            # "runtime error: Query timed out" / "out of memory" – that is a failure, not "nothing here".
            remark = str(res.get("remark") or "")
            if re.search(r"runtime error|timed out|out of memory|too busy", remark, re.I):
                print(f"  {url.split('/')[2]}: {remark[:90]} – trying the next server…")
                time.sleep(5)
                continue
            return res.get("elements", [])
        except Exception as e:  # noqa: BLE001
            print(f"  {url.split('/')[2]} busy or too slow ({str(e)[:60]}); trying the next server…")
            time.sleep(5)
    return None


def overpass_query(body, bbox, depth=0):
    """Run an Overpass query for a box ({bb} in body). If every server fails, the box is split into
    4 smaller boxes and each is asked separately (up to 2 levels = 16 pieces). Shared with build_osm_layers.py."""
    els = _ask(body, bbox)
    if els is not None:
        return els
    if depth >= 2:
        print("  Still no answer for this piece. Waiting 60 s and trying once more…")
        time.sleep(60)
        els = _ask(body, bbox)
        if els is not None:
            return els
        raise SystemExit("OpenStreetMap servers did not answer. Try again later (they are busiest in European daytime), "
                         "or set OVERPASS_URL to another Overpass server.")
    w, s, e, n = bbox
    mx, my = (w + e) / 2, (s + n) / 2
    print(f"  Splitting this area into 4 smaller pieces (level {depth + 1})…")
    out, seen = [], set()
    for box in ((w, s, mx, my), (mx, s, e, my), (w, my, mx, n), (mx, my, e, n)):
        for el in overpass_query(body, box, depth + 1):
            k = (el.get("type"), el.get("id"))
            if k not in seen:                    # an element crossing two pieces comes back twice
                seen.add(k)
                out.append(el)
    return out


def to_features(elements):
    feats = []
    for el in elements:
        tags = el.get("tags", {})
        kind = KINDS.get(tags.get("water") or tags.get("waterway") or tags.get("landuse") or tags.get("natural"), "water body")
        name = tags.get("name:en") or tags.get("name") or ""
        g = None
        try:
            if el["type"] == "way" and "geometry" in el:
                pts = [(p["lon"], p["lat"]) for p in el["geometry"]]
                if tags.get("waterway") and tags["waterway"] != "riverbank":
                    g = LineString(pts) if len(pts) > 1 else None
                elif len(pts) >= 4 and pts[0] == pts[-1]:
                    g = Polygon(pts)
            elif el["type"] == "relation":
                g = relation_outline(el)
        except GEOMETRY_ERRORS:
            g = None
        if g is None or g.is_empty:
            continue
        g = shapely.make_valid(g)
        feats.append({"type": "Feature", "properties": {"name": name, "kind": kind, "osm": f"{el['type']}/{el['id']}"},
                      "geometry": mapping(shapely.set_precision(g, 1e-6))})
    return feats


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from", dest="src", help="existing water bodies GeoJSON (lon/lat) to use instead of OSM")
    S.add_state_args(ap)
    a = ap.parse_args()
    state = S.resolve_state(a.state)
    data_dir = S.resolve_data_dir(HERE, state, a.data_dir)
    out_path = os.path.join(data_dir, "water_bodies.geojson")
    if a.src:
        with open(a.src, encoding="utf-8") as f:
            fc = json.load(f)
        for ft in fc.get("features", []):
            pr = ft.setdefault("properties", {})
            pr.setdefault("name", pr.get("NAME") or pr.get("Name") or pr.get("tank_name") or "")
            pr.setdefault("kind", pr.get("TYPE") or pr.get("type") or "water body")
            shape(ft["geometry"])                        # fails loudly on a broken file
        fc["source"] = f"Water bodies layer from {os.path.basename(a.src)}"
    else:
        feats, seen = [], set()
        for code, bbox in district_boxes(data_dir).items():
            print(f"District {code}: asking OpenStreetMap for water features in {tuple(round(x, 3) for x in bbox)}…")
            for ft in to_features(overpass(bbox)):
                if ft["properties"]["osm"] not in seen:
                    seen.add(ft["properties"]["osm"])
                    feats.append(ft)
            print(f"  total so far: {len(feats):,}")
        fc = {"type": "FeatureCollection", "features": feats,
              "source": "OpenStreetMap contributors (ODbL) – water, reservoirs, rivers, canals"}
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(fc, f, ensure_ascii=False)
    print(f"Wrote {len(fc['features']):,} water features to {out_path}. Restart the map server.")


if __name__ == "__main__":
    sys.exit(main())