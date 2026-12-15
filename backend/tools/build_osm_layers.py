"""Build OpenStreetMap layers for the districts loaded in PlotChoice.

  python tools/build_osm_layers.py              # all layers (needs internet)
  python tools/build_osm_layers.py burial       # only burial grounds
  python tools/build_osm_layers.py power        # only HT power lines
  python tools/build_osm_layers.py nearby       # schools, hospitals, colleges, bus stands, railway / metro
                                                # stations, airports, IT parks, rail & metro lines,
                                                # industrial areas, landfills  (+ NH intersections)

Writes data/burial_grounds.geojson, data/power_lines.geojson and data/amenities.geojson. Restart the map server after.
Source: OpenStreetMap contributors (ODbL). Coverage is good for big cemeteries and transmission
lines, weaker for small village burial grounds and 11 kV lines – the A-Register is the official
record for burial grounds (மயானம் / சுடுகாடு).
"""
import argparse, json, os, sys

import shapely
from shapely.geometry import LineString, Point, Polygon, mapping

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import states as S  # noqa: E402
from build_water import DATA, GEOMETRY_ERRORS, district_boxes, overpass_query, relation_outline   # noqa: E402

NEARBY_QUERY = """
  nwr["amenity"="school"]({bb});
  nwr["amenity"~"^(college|university)$"]({bb});
  nwr["amenity"~"^(hospital|clinic)$"]({bb}); nwr["healthcare"="hospital"]({bb});
  nwr["amenity"="bus_station"]({bb});
  node["railway"~"^(station|halt)$"]({bb});
  node["station"="subway"]({bb}); node["railway"="station"]["subway"="yes"]({bb});
  nwr["aeroway"="aerodrome"]({bb});
  nwr["name"~"IT Park|Tech ?Park|TIDEL|ELCOT|Software Park|IT SEZ|Knowledge Park|Infopark",i]({bb});
  way["landuse"="industrial"]({bb}); relation["landuse"="industrial"]({bb});
  nwr["landuse"="landfill"]({bb}); nwr["name"~"dump ?yard|landfill|compost yard",i]({bb});
  way["railway"="rail"]["usage"~"^(main|branch)$"]({bb}); way["railway"="subway"]({bb});"""

LAYERS = {
    "burial": {
        "out": "burial_grounds.geojson",
        "query": """
  way["landuse"="cemetery"]({bb}); relation["landuse"="cemetery"]({bb});
  way["amenity"="grave_yard"]({bb}); relation["amenity"="grave_yard"]({bb}); node["amenity"="grave_yard"]({bb});
  way["amenity"="crematorium"]({bb}); node["amenity"="crematorium"]({bb});""",
        "source": "OpenStreetMap contributors (ODbL) – cemeteries, burial grounds, crematoria",
    },
    "power": {
        "out": "power_lines.geojson",
        "query": """
  way["power"="line"]({bb}); way["power"="minor_line"]({bb}); way["power"="cable"]["location"!="underground"]({bb});
  node["power"="tower"]({bb});""",
        "source": "OpenStreetMap contributors (ODbL) – power lines and towers",
    },
}


def _kv(v):
    """'230000;110000' -> 230 (highest, in kV)"""
    best = 0
    for part in str(v or "").replace(",", ";").split(";"):
        try:
            best = max(best, int(float(part.strip())) // 1000)
        except ValueError:
            pass
    return best


def features(layer, elements):
    out = []
    for el in elements:
        tags = el.get("tags", {})
        g = None
        try:
            if el["type"] == "node":
                g = Point(el["lon"], el["lat"])
            elif el["type"] == "way" and "geometry" in el:
                pts = [(p["lon"], p["lat"]) for p in el["geometry"]]
                if layer == "burial" and len(pts) >= 4 and pts[0] == pts[-1]:
                    g = Polygon(pts)
                elif len(pts) > 1:
                    g = LineString(pts)
            elif el["type"] == "relation":
                g = relation_outline(el)
        except GEOMETRY_ERRORS:
            g = None
        if g is None or g.is_empty:
            continue
        if layer == "burial":
            kind = "crematorium" if tags.get("amenity") == "crematorium" else "burial ground"
            props = {"name": tags.get("name:en") or tags.get("name") or "", "kind": kind}
        else:
            if tags.get("power") == "tower":
                props = {"kind": "tower", "kv": 0, "name": ""}
            else:
                kv = _kv(tags.get("voltage"))
                props = {"kind": "line" if tags.get("power") == "line" else "minor line", "kv": kv,
                         "name": tags.get("name") or tags.get("operator") or ""}
        props["osm"] = f"{el['type']}/{el['id']}"
        out.append({"type": "Feature", "properties": props,
                    "geometry": mapping(shapely.set_precision(shapely.make_valid(g), 1e-6))})
    return out


def _category(tags):
    """Which PlotChoice category an OpenStreetMap element belongs to (None = not used)."""
    a, name = tags.get("amenity", ""), tags.get("name", "")
    import re as _re
    if tags.get("railway") == "subway":
        return "metro_line"
    if tags.get("railway") == "rail":
        return "rail_line"
    if tags.get("landuse") == "landfill" or _re.search(r"dump ?yard|landfill|compost yard", name, _re.I):
        return "landfill"
    if tags.get("aeroway") == "aerodrome":
        civil = tags.get("iata") or _re.search(r"airport", name, _re.I) or tags.get("aerodrome") in ("international", "public", "regional")
        return "airport" if civil and tags.get("military") is None and tags.get("aerodrome:type") != "military" else None
    if tags.get("station") == "subway" or (tags.get("railway") == "station" and tags.get("subway") == "yes"):
        return "metro"
    if tags.get("railway") in ("station", "halt"):
        return "railway"
    if _re.search(r"IT Park|Tech ?Park|TIDEL|ELCOT|Software Park|IT SEZ|Knowledge Park|Infopark", name, _re.I):
        return "it_park"
    if a == "school":
        return "school"
    if a in ("college", "university"):
        return "college"
    if a == "hospital" or tags.get("healthcare") == "hospital":
        return "hospital"
    if a == "clinic":
        return "clinic"
    if a == "bus_station":
        return "bus_stand"
    if tags.get("landuse") == "industrial":
        return "industrial"
    return None


AREA_CATS = {"industrial", "landfill", "airport", "it_park", "college", "hospital", "school"}   # keep the outline


def nearby_features(elements):
    out = []
    for el in elements:
        tags = el.get("tags", {})
        cat = _category(tags)
        if not cat:
            continue
        g = None
        try:
            if el["type"] == "node":
                g = Point(el["lon"], el["lat"])
            elif el["type"] == "way" and "geometry" in el:
                pts = [(p["lon"], p["lat"]) for p in el["geometry"]]
                if cat in ("rail_line", "metro_line"):
                    g = LineString(pts) if len(pts) > 1 else None
                elif len(pts) >= 4 and pts[0] == pts[-1]:
                    g = Polygon(pts)
                    if cat not in AREA_CATS:
                        g = g.representative_point()
                elif pts:
                    g = Point(pts[0])
            elif el["type"] == "relation":
                g = relation_outline(el)
                if g is not None and cat not in AREA_CATS:
                    g = g.representative_point()
        except GEOMETRY_ERRORS:
            g = None
        if g is None or g.is_empty:
            continue
        out.append({"type": "Feature", "geometry": mapping(shapely.set_precision(shapely.make_valid(g), 1e-6)),
                    "properties": {"cat": cat, "name": tags.get("name:en") or tags.get("name") or "",
                                   "osm": f"{el['type']}/{el['id']}"}})
    return out


def nh_intersections(data_dir=DATA):
    """Points where two national highways cross (from data/highways.geojson)."""
    path = os.path.join(data_dir, "highways.geojson")
    if not os.path.exists(path):
        return []
    from shapely.geometry import shape
    with open(path, encoding="utf-8") as f:
        roads = [(ft["properties"].get("name") or "NH", shape(ft["geometry"])) for ft in json.load(f)["features"]]
    pts = []
    for i in range(len(roads)):
        for j in range(i + 1, len(roads)):
            x = roads[i][1].intersection(roads[j][1])
            for p in getattr(x, "geoms", [x]):
                if p.geom_type == "Point":
                    pts.append({"type": "Feature", "geometry": mapping(p),
                                "properties": {"cat": "junction", "name": f"{roads[i][0]} × {roads[j][0]}", "osm": ""}})
    return pts


def build_nearby(data_dir=DATA, state=None):
    cfg = S.state_config(state)
    feats, seen = [], set()
    for code, bbox in district_boxes(data_dir).items():
        print(f"[nearby] district {code}: asking OpenStreetMap…")
        for ft in nearby_features(overpass_query(NEARBY_QUERY, bbox)):
            if ft["properties"]["osm"] not in seen:
                seen.add(ft["properties"]["osm"])
                feats.append(ft)
        print(f"  total so far: {len(feats):,}")
    # airports are few and often outside the district box: one statewide query for them
    print(f"[nearby] airports in {cfg['name']}…")
    for ft in nearby_features(overpass_query('nwr["aeroway"="aerodrome"]({bb});', cfg["bbox"])):
        if ft["properties"]["osm"] not in seen:
            seen.add(ft["properties"]["osm"])
            feats.append(ft)
    junctions = nh_intersections(data_dir)
    feats += junctions
    counts = {}
    for ft in feats:
        counts[ft["properties"]["cat"]] = counts.get(ft["properties"]["cat"], 0) + 1
    path = os.path.join(data_dir, "amenities.geojson")
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": feats,
                   "source": "OpenStreetMap contributors (ODbL); NH intersections from the highway layer"}, f, ensure_ascii=False)
    print(f"Wrote {len(feats):,} features to {path}: " + ", ".join(f"{k} {v}" for k, v in sorted(counts.items())))


def build(layer, data_dir=DATA):
    spec = LAYERS[layer]
    feats, seen = [], set()
    for code, bbox in district_boxes(data_dir).items():
        print(f"[{layer}] district {code}: asking OpenStreetMap…")
        for ft in features(layer, overpass_query(spec["query"], bbox)):
            if ft["properties"]["osm"] not in seen:
                seen.add(ft["properties"]["osm"])
                feats.append(ft)
        print(f"  total so far: {len(feats):,}")
    path = os.path.join(data_dir, spec["out"])
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": feats, "source": spec["source"]}, f, ensure_ascii=False)
    print(f"Wrote {len(feats):,} features to {path}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("layers", nargs="*", help="burial, power, nearby (default: all)")
    S.add_state_args(ap)
    a = ap.parse_args()
    state = S.resolve_state(a.state)
    data_dir = S.resolve_data_dir(HERE, state, a.data_dir)
    wanted = a.layers or list(LAYERS) + ["nearby"]
    for layer in wanted:
        if layer == "nearby":
            build_nearby(data_dir, state)
            continue
        if layer not in LAYERS:
            raise SystemExit(f"Unknown layer '{layer}'. Use: {', '.join(list(LAYERS) + ['nearby'])}")
        build(layer, data_dir)
    print("Done. Restart the map server.")


if __name__ == "__main__":
    main()