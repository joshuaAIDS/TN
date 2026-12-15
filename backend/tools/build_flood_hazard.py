"""Build data/flood/chennai_flood_hazard.geojson: Chennai flood hazard zones (high / moderate / low) for PlotChoice.

  python tools/build_flood_hazard.py                  # download the KML into data/flood/ and convert it
  python tools/build_flood_hazard.py --from FILE.kml  # convert a KML or KMZ you downloaded in your browser

Source: "Chennai Flood Hazard Zones Map" in the "Chennai Flooding Data" dataset of the OpenCity urban data portal
(https://data.opencity.in/dataset/chennai-flooding-data). The portal credits Vaidyanathan R / Greater Chennai
Corporation and lists the licence as "Other (Public Domain)".

The portal sits behind a browser check that scripts cannot pass, and this tool does not try to get round it. When the
download is refused (exit status 2), open the dataset page in a browser, download the KML and run again with --from.

The output holds one feature per zone per 0.01 degree grid cell (about 1 km), so the map server's index stays small
and a plot only ever meets short outlines. Outside the outlines the hazard is not mapped.
"""
import argparse
import json
import math
import os
import re
import shutil
import ssl
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

import numpy as np
import shapely
from shapely.geometry import Polygon, mapping

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(HERE, "data", "flood")
OUT = os.path.join(OUT_DIR, "chennai_flood_hazard.geojson")
RAW = os.path.join(OUT_DIR, "chennai_flood_hazard_zones.kml")
PAGE = "https://data.opencity.in/dataset/chennai-flooding-data/resource/e61afe07-0f52-4be9-bdf3-5eb0f62b2ed6"
URL = ("https://data.opencity.in/dataset/022dd080-e927-40d7-897d-adf3ee98ad69/resource/"
       "e61afe07-0f52-4be9-bdf3-5eb0f62b2ed6/download/7f29da20-6621-4b49-b0cf-28b9d1de232b.kml")
SOURCE = "Chennai Flood Hazard Zones Map (Greater Chennai Corporation, via OpenCity data.opencity.in)"
LICENCE = "Other (Public Domain), as listed on the portal"
LISTED_DATE = "2025-11-25"          # last update the portal lists for this resource
CELL = 0.01                         # degrees
MAX_BYTES = 300_000_000             # the published KML is about 40 MB
ZONES = ("high", "moderate", "low")
ZONE_WORDS = ((re.compile(r"\b(very high|high)\b"), "high"), (re.compile(r"\b(moderate|medium)\b"), "moderate"),
              (re.compile(r"\b(very low|low)\b"), "low"))
BLOCKED = 2


def _tag(el):
    return el.tag.rsplit("}", 1)[-1]


def _child_text(el, name):
    for ch in el:
        if _tag(ch) == name:
            return (ch.text or "").strip()
    return ""


def classify(texts):
    """The zone named by the first text that names exactly one zone ('High Hazard', '#moderate_risk', ...)."""
    for text in texts:
        words = re.sub(r"[_#\-]", " ", text or "").lower()
        found = {zone for rx, zone in ZONE_WORDS if rx.search(words)}
        if len(found) == 1:
            return found.pop()
    return None


def _texts(pm, folders):
    """What can name a placemark's zone, most specific first: its data fields, name, style, folders, description."""
    data = [el.text or "" for el in pm.iter() if _tag(el) in ("value", "SimpleData")]
    style = _child_text(pm, "styleUrl")
    return data + [_child_text(pm, "name"), style, *folders, _child_text(pm, "description")]


def _ring(el):
    for c in el.iter():
        if _tag(c) == "coordinates":
            pts = []
            for tok in (c.text or "").split():
                xy = tok.split(",")
                if len(xy) >= 2:
                    pts.append((float(xy[0]), float(xy[1])))
            return pts
    return []


def _polygons(pm):
    out = []
    for poly in (el for el in pm.iter() if _tag(el) == "Polygon"):
        outer, holes = [], []
        for part in poly:
            rings = [_ring(r) for r in part.iter() if _tag(r) == "LinearRing"]
            if _tag(part) == "outerBoundaryIs" and rings:
                outer = rings[0]
            elif _tag(part) == "innerBoundaryIs":
                holes += [r for r in rings if len(r) >= 4]
        if len(outer) >= 4:
            g = shapely.make_valid(Polygon(outer, holes))
            out += [p for p in shapely.get_parts(g) if p.geom_type == "Polygon" and not p.is_empty]
    return out


def placemarks(el, folders=()):
    """(texts, polygons) for every placemark, with the names of the folders it sits in (nearest first)."""
    tag = _tag(el)
    if tag == "Placemark":
        yield _texts(el, folders), _polygons(el)
        return
    if tag in ("Folder", "Document"):
        name = _child_text(el, "name")
        folders = (name, *folders) if name else folders
    for ch in el:
        yield from placemarks(ch, folders)


def _parse(path):
    """The KML tree of a .kml file or of the first .kml inside a .kmz. Downloaded files are data: size-checked,
    parsed by expat without external entities, never run."""
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as z:
            member = next((m for m in z.infolist() if m.filename.lower().endswith(".kml")), None)
            if member is None or member.file_size > MAX_BYTES:
                raise SystemExit(f"{path}: no KML inside, or the KML is too large")
            with z.open(member) as f:
                return ET.parse(f).getroot()
    if os.path.getsize(path) > MAX_BYTES:
        raise SystemExit(f"{path} is larger than {MAX_BYTES // 1_000_000} MB: not the flood hazard KML")
    return ET.parse(path).getroot()


def read_zones(path):
    """{zone: [polygons]} and how many placemarks could not be read as a zone polygon."""
    by_zone, skipped = {z: [] for z in ZONES}, 0
    for texts, polys in placemarks(_parse(path)):
        zone = classify(texts)
        if zone is None or not polys:
            skipped += 1
            continue
        by_zone[zone] += polys
    return by_zone, skipped


def grid_pieces(polys, cell=CELL):
    """The union of the polygons, cut along a cell x cell grid: one polygonal geometry per occupied cell."""
    arr = np.asarray(polys, dtype=object)
    tree = shapely.STRtree(arr)
    w, s, e, n = shapely.total_bounds(arr)
    out = []
    for i in range(math.floor(w / cell), math.ceil(e / cell)):
        for j in range(math.floor(s / cell), math.ceil(n / cell)):
            sq = shapely.box(i * cell, j * cell, (i + 1) * cell, (j + 1) * cell)
            hits = tree.query(sq, predicate="intersects")
            if not len(hits):
                continue
            piece = shapely.set_precision(shapely.union_all(shapely.intersection(arr[hits], sq)), 1e-6)
            parts = [p for p in shapely.get_parts(piece) if p.geom_type == "Polygon" and not p.is_empty]
            if parts:
                out.append(shapely.multipolygons(parts) if len(parts) > 1 else parts[0])
    return out


def _ctx():
    try:                                    # check certificates with the computer's own store, like the browser
        import truststore
        return truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    except ImportError:
        return ssl.create_default_context()


def _refused(why):
    print(f"The portal refused the download ({why}). It asks for a browser check that this tool does not get round.\n"
          f"  1. Open {PAGE} in your browser and download the KML.\n"
          f"  2. python tools/build_flood_hazard.py --from <the downloaded file>")
    sys.exit(BLOCKED)


def download(dest):
    print(f"Downloading {URL}")
    part = dest + ".part"
    req = urllib.request.Request(URL, headers={"User-Agent": "PlotChoice data build"})
    try:
        with urllib.request.urlopen(req, timeout=300, context=_ctx()) as r:
            if "html" in (r.headers.get("Content-Type") or ""):
                _refused("it sent a web page instead of the KML")
            with open(part, "wb") as f:
                shutil.copyfileobj(r, f)
    except urllib.error.HTTPError as e:
        _refused(f"HTTP {e.code} {e.reason}")
    except urllib.error.URLError as e:
        raise SystemExit(f"Could not reach data.opencity.in ({e.reason}). Check the connection and run this again.")
    with open(part, "rb") as f:
        head = f.read(200).lstrip()
    if not (head.startswith(b"<?xml") or head.startswith(b"<kml") or head.startswith(b"PK")):
        os.remove(part)
        _refused("the response is not a KML file")
    os.replace(part, dest)                 # only a complete file gets the real name


def build(src, out, dataset_date):
    by_zone, skipped = read_zones(src)
    if not any(by_zone.values()):
        raise SystemExit(f"No polygon in {src} is named high, moderate or low hazard ({skipped} placemarks read). "
                         "Check that this is the flood hazard zones KML.")
    feats = [{"type": "Feature", "properties": {"zone": z}, "geometry": mapping(g)}
             for z in ZONES if by_zone[z] for g in grid_pieces(by_zone[z])]
    meta = {"source": SOURCE, "licence": LICENCE, "url": PAGE, "dataset_date": dataset_date,
            "fetched_at": time.strftime("%Y-%m-%d", time.localtime(os.path.getmtime(src))),
            "cell_deg": CELL, "polygons": {z: len(by_zone[z]) for z in ZONES}, "skipped_placemarks": skipped}
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", **meta, "features": feats}, f, ensure_ascii=False, separators=(",", ":"))
    return meta, len(feats)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--from", dest="src", help="a KML / KMZ you downloaded yourself")
    ap.add_argument("--dataset-date", default=LISTED_DATE, help=f"date of the dataset version (default {LISTED_DATE})")
    a = ap.parse_args()
    os.makedirs(OUT_DIR, exist_ok=True)
    src = a.src or RAW
    if not a.src and not os.path.exists(RAW):
        download(RAW)
    if not os.path.isfile(src):
        raise SystemExit(f"File not found: {src}")
    meta, n = build(src, OUT, a.dataset_date)
    print(f"Wrote {n:,} zone pieces to {os.path.relpath(OUT, HERE)} from "
          + ", ".join(f"{k} {v:,}" for k, v in meta["polygons"].items()) + " polygons"
          + (f"; {meta['skipped_placemarks']} placemarks were not zone polygons" if meta["skipped_placemarks"] else "")
          + ". Restart the map server.")


if __name__ == "__main__":
    main()
