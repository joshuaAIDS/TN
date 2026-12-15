import json
import os

import numpy as np
import shapely
from shapely.errors import ShapelyError
from shapely.geometry import shape

import geo_cache

# Files at least this big are read through data/_cache (WKB): water bodies took 11.4 s and ~1 GB from GeoJSON.
CACHE_MIN_BYTES = 2_000_000


def _parse_fc(path):
    """Valid, non-empty geometries of a GeoJSON file, their properties and its top-level fields."""
    with open(path, encoding="utf-8") as f:
        fc = json.load(f)
    geoms, props = [], []
    for ft in fc.get("features", []):
        try:
            g = shapely.make_valid(shape(ft["geometry"]))
        except (KeyError, TypeError, ValueError, AttributeError, ShapelyError):
            continue
        if not g.is_empty:
            geoms.append(g)
            props.append(ft.get("properties") or {})
    return geoms, props, {k: v for k, v in fc.items() if k not in ("type", "features")}


def _read_fc(path):
    """Valid, non-empty geometries of a GeoJSON file, their properties and its top-level fields ([], [], {} if missing)."""
    if not os.path.exists(path):
        return [], [], {}
    if os.path.getsize(path) < CACHE_MIN_BYTES:
        return _parse_fc(path)

    def build():
        geoms, props, meta = _parse_fc(path)
        if not geoms:                   # an empty layer is stored as one row holding only the file's fields
            return {"g:geom": [None], "j:props": [None], "j:meta": [meta]}
        return {"g:geom": geoms, "j:props": props, "j:meta": [meta] + [None] * (len(geoms) - 1)}

    name = os.path.splitext(os.path.basename(path))[0]
    cols = geo_cache.load(os.path.dirname(path), name, [path], build, key="fc")
    geoms = list(cols["g:geom"])
    meta = (cols["j:meta"][0] if cols["j:meta"] else None) or {}
    if geoms == [None]:
        return [], [], meta
    return geoms, cols["j:props"], meta


class _Lazy:
    """A read-only list whose items are decoded from their stored form only when read (a few per plot click)."""

    def __init__(self, stored, decode):
        self._stored, self._decode = stored, decode

    def __len__(self):
        return len(self._stored)

    def __getitem__(self, j):
        return self._decode(self._stored[j])

    def __iter__(self):
        return (self[j] for j in range(len(self)))


def _json_props(text):
    return json.loads(text) if text else {}


def read_fc_lazy(path):
    """(geoms, props, index, meta) of a large GeoJSON file, keeping each shape as WKB until it is read.

    The index is built on the shapes' bounding boxes, so tree.query(window) gives the same candidates as an
    index of the shapes themselves. Water bodies: 619 MB as shapes, about 120 MB this way. Small files (and a
    missing cache) give plain lists and an index of the shapes.
    """
    if not os.path.exists(path) or os.path.getsize(path) < CACHE_MIN_BYTES or not geo_cache.enabled():
        geoms, props, meta = _read_fc(path)
        return geoms, props, (shapely.STRtree(geoms) if geoms else None), meta

    def build():
        geoms, props, meta = _parse_fc(path)
        if not geoms:
            return {"g:geom": [None], "g:box": [None], "j:props": [None], "j:meta": [meta]}
        return {"g:geom": geoms, "g:box": list(shapely.envelope(np.asarray(geoms, dtype=object))),
                "j:props": props, "j:meta": [meta] + [None] * (len(geoms) - 1)}

    name = os.path.splitext(os.path.basename(path))[0] + "_lazy"
    cols = geo_cache.load(os.path.dirname(path), name, [path], build, key="fc-lazy", raw=True)
    meta = _json_props(cols["j:meta"][0]) if cols["j:meta"] else {}
    if cols["g:geom"] == [None]:
        return [], [], None, meta
    boxes = shapely.from_wkb(np.asarray(cols["g:box"], dtype=object))
    return (_Lazy(cols["g:geom"], shapely.from_wkb), _Lazy(cols["j:props"], _json_props),
            shapely.STRtree(boxes), meta)


def _load_fc(path):
    geoms, props, meta = _read_fc(path)
    return geoms, props, (shapely.STRtree(geoms) if geoms else None), meta.get("source", "")
