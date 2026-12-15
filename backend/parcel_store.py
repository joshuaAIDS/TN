"""Survey plots for the map server.

Statewide mode (data/districts/index.json, built by tools/build_statewide.py) loads each district the first
time it is viewed and keeps only the MAX_DISTRICTS most recently used in memory. Single mode
(data/parcels.parquet from tools/add_district.py) loads everything at start.

A plot id is district_number * OFFSET + its row in that district, so ids are unique statewide.
"""
import json
import os
import sys
import threading
import time
from collections import OrderedDict

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq
import shapely
from shapely.geometry import box, shape

import geo_cache
import roads
from roads import RoadWidening
from survey_numbers import norm_survey, survey_lineage  # noqa: F401  (survey_lineage is part of this module's API)

OFFSET = 10_000_000
DEFAULT_MAX_DISTRICTS = 3
MAX_VILLAGE_SETS = 12
LOAD_WAIT_S = 600


def _keys(survey_number, sub_division) -> tuple[str, ...]:
    survey, sub = norm_survey(survey_number), norm_survey(sub_division)
    return (survey, f"{survey}/{sub}") if sub else (survey,)


def _survey_keys(row: dict) -> tuple[str, ...]:
    return _keys(row["survey_number"], row.get("sub_division"))


class Rows:
    """The plots' attribute columns, dictionary-encoded: a few MB per district instead of one dict per plot
    (444 bytes x 139k plots = 74 MB). rows[i] gives the plot's dict as before; rows.value(i, name) one value."""

    def __init__(self, table: pa.Table):
        self.names = list(table.column_names)
        self.n = table.num_rows
        self._cols = {}
        for name in self.names:
            col = table.column(name).combine_chunks()
            try:
                enc = pc.dictionary_encode(col)
                values = enc.dictionary.to_pylist() + [None]                  # the last slot stands for null
                codes = enc.indices.fill_null(len(values) - 1).to_numpy(zero_copy_only=False).astype(np.int32)
            except (pa.ArrowNotImplementedError, pa.ArrowInvalid, pa.ArrowTypeError):
                values, codes = col.to_pylist(), None
            self._cols[name] = (codes, values)

    def __len__(self) -> int:
        return self.n

    def value(self, i: int, name: str):
        codes, values = self._cols[name]
        return values[i] if codes is None else values[codes[i]]

    def column(self, name: str) -> list:
        codes, values = self._cols[name]
        return list(values) if codes is None else [values[c] for c in codes.tolist()]

    def __getitem__(self, i: int) -> dict:
        return {name: self.value(i, name) for name in self.names}

    def __iter__(self):
        return (self[i] for i in range(self.n))


class SurveyIndex(dict):
    """(village code, survey key) -> plot rows. Most keys have one plot, kept as a bare int instead of a list,
    and survey keys repeated across villages ("1", "2/1") are stored once; get() still returns a list."""

    def add(self, key: tuple[str, str], i: int) -> None:
        have = dict.get(self, key)
        if have is None:
            self[key] = i
        elif isinstance(have, list):
            have.append(i)
        else:
            self[key] = [have, i]

    def get(self, key, default=None):
        have = dict.get(self, key)
        if have is None:
            return default
        return have if isinstance(have, list) else [have]


def _plot_shapes(path: str, data_dir: str, shared_roads: "RoadWidening | None"):
    """(shapes, corridor hits) of a plots file: repaired shapes and their road-corridor overlaps, cached in
    data/_cache so a district loads in about a second instead of 4-5 s (repairing every shape took 0.5 s,
    the corridor overlaps 2 s)."""
    def build():
        t = pq.read_table(path, columns=["geometry"])
        geoms = shapely.make_valid(shapely.from_wkb(np.asarray(t.column("geometry").to_pylist(), dtype=object)))
        del t
        rw = shared_roads or RoadWidening(data_dir, [], [], shapely.STRtree([]))
        hits = rw._corridor_hits(geoms, shapely.STRtree(geoms))
        return {"g:geom": list(geoms), "j:hits": [hits.get(i) for i in range(len(geoms))]}

    hw = os.path.join(data_dir, "highways.geojson")
    key = f"plots|{roads.ROW_STANDARD_M}|{roads.ROW_MIN_M}"
    name = "plots_" + os.path.basename(os.path.dirname(os.path.abspath(path)))
    cols = geo_cache.load(data_dir, name, [path, hw], build, key)
    geoms = np.asarray(cols["g:geom"], dtype=object)
    if not geoms.size:
        geoms = np.empty(0, dtype=object)
    hits = {i: h for i, h in enumerate(cols["j:hits"]) if h}
    return geoms, hits


def _max_districts() -> int:
    return max(1, int(os.environ.get("MAX_DISTRICTS", DEFAULT_MAX_DISTRICTS)))


def _read_json(path: str):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


class Store:
    """The plots of one district, or of the whole single-file dataset."""

    def __init__(self, num: int, code: str, folder: str, data_dir: str, shared_roads: RoadWidening | None = None,
                 state: str = "TN"):
        t0 = time.time()
        path = os.path.join(folder, "parcels.parquet")
        self.num, self.code, self.state = num, code, state
        attrs = [c for c in pq.read_schema(path).names if c != "geometry"]
        self.rows = Rows(pq.read_table(path, columns=attrs))
        self.geoms, hits = _plot_shapes(path, data_dir, shared_roads)
        geo_cache.release_arrow_memory()
        self.tree = shapely.STRtree(self.geoms)
        self.by_vs = SurveyIndex()
        for i, (v, sn, sd) in enumerate(zip(self.rows.column("lgd_village_code"), self.rows.column("survey_number"),
                                            self.rows.column("sub_division"))):
            for key in _keys(sn, sd):
                self.by_vs.add((v, sys.intern(key)), i)
        self.rw = RoadWidening(data_dir, self.rows, self.geoms, self.tree, shared=shared_roads, hits=hits)
        self.bounds = [round(x, 5) for x in shapely.total_bounds(self.geoms)] if len(self.geoms) else None
        print(f"[map] loaded district {code}: {len(self.rows):,} plots in {time.time() - t0:.0f} s", flush=True)

    def gid(self, i: int) -> int:
        return self.num * OFFSET + int(i)


class Villages:
    """Village outlines of one district, for drawing."""

    def __init__(self, path: str):
        self.features = _read_json(path)["features"]
        self.bounds = (np.array([shape(f["geometry"]).bounds for f in self.features]) if self.features
                       else np.zeros((0, 4)))

    def in_bbox(self, b: list[float]) -> list[dict]:
        bb = self.bounds
        m = (bb[:, 2] >= b[0]) & (bb[:, 0] <= b[2]) & (bb[:, 3] >= b[1]) & (bb[:, 1] <= b[3])
        return [self.features[i] for i in np.flatnonzero(m)]


class Registry:
    def __init__(self, data_dir: str, sources: list[tuple[str, str]] | None = None):
        self.data = data_dir
        self.sources = list(sources) if sources else [("TN", data_dir)]
        self.multi = len(self.sources) > 1
        self.dist_dir = os.path.join(data_dir, "districts")
        self.dist_folder: dict[str, str] = {}
        self.dist_data: dict[str, str] = {}
        self.dist_state: dict[str, str] = {}
        self.lock = threading.Lock()
        # One district loads at a time, so peak memory stays at max_loaded + 1 districts.
        self.load_slot = threading.Lock()
        self.loading: dict[str, threading.Event] = {}
        self.loaded: OrderedDict[str, Store] = OrderedDict()
        self.vloaded: OrderedDict[str, Villages] = OrderedDict()
        self.vload_slot = threading.Lock()          # one village-outline load at a time, so none loads twice
        self.max_loaded = _max_districts()
        self.shared_roads: RoadWidening | None = None
        self.shared_roads_map: dict[str, RoadWidening] = {}
        if self.multi or os.path.exists(os.path.join(self.dist_dir, "index.json")):
            self._init_statewide()
        else:
            self._init_single()

    def _init_statewide(self) -> None:
        self.mode = "statewide"
        self.districts, self.village_index, outline_feats = [], [], []
        num = 0
        for st_code, st_dir in self.sources:
            ddir = os.path.join(st_dir, "districts")
            if not os.path.exists(os.path.join(ddir, "index.json")):
                continue
            for d in _read_json(os.path.join(ddir, "index.json"))["districts"]:
                num += 1
                code = d["code"]
                entry = {**d, "state": st_code} if self.multi else d
                self.districts.append(entry)
                self.dist_folder[code] = os.path.join(ddir, code)
                self.dist_data[code] = st_dir
                self.dist_state[code] = st_code
            self.village_index += _read_json(os.path.join(st_dir, "villages_index.json"))
            ol = _read_json(os.path.join(ddir, "outlines.geojson"))
            for f in ol["features"]:
                if self.multi:
                    outline_feats.append({**f, "properties": {**f["properties"], "state": st_code}})
                else:
                    outline_feats.append(f)
        self.num = {d["code"]: n + 1 for n, d in enumerate(self.districts)}
        self.village_district = {v["code"]: v["d"] for v in self.village_index}
        self.outlines = {"type": "FeatureCollection", "features": outline_feats}
        # District bboxes overlap heavily, so the outlines decide which district a point or view is in.
        self.ol_codes = [f["properties"]["code"] for f in self.outlines["features"]]
        ol_geoms = [shape(f["geometry"]).buffer(0.01) for f in self.outlines["features"]]
        self.ol_tree = shapely.STRtree(ol_geoms) if ol_geoms else None
        self.total_parcels = sum(d["parcels"] for d in self.districts)
        bbs = [d["bbox"] for d in self.districts if d.get("bbox")]
        self.total_bounds = [min(b[0] for b in bbs), min(b[1] for b in bbs), max(b[2] for b in bbs), max(b[3] for b in bbs)]
        print(f"[map] statewide mode: {len(self.districts)} districts, {self.total_parcels:,} plots "
              f"(loaded on demand, {self.max_loaded} kept in memory)", flush=True)

    def _init_single(self) -> None:
        self.mode = "single"
        print("Loading parcels…", flush=True)
        self.single = Store(0, "all", self.data, self.data)
        self.loaded["all"] = self.single
        self.villages_all = Villages(os.path.join(self.data, "villages.geojson"))
        self.total_parcels = len(self.single.rows)
        self.total_bounds = self.single.bounds
        self.village_index = None
        self.districts = None

    def codes_for_point(self, lng: float, lat: float) -> list[str]:
        if self.mode == "single":
            return ["all"]
        pt = shapely.Point(lng, lat)
        if self.ol_tree is not None:
            hits = [self.ol_codes[i] for i in self.ol_tree.query(pt, predicate="intersects")]
            if hits:
                return hits
            # Outside every outline (a city area with no survey plots): only the nearest district within about 2 km.
            return [self.ol_codes[i] for i in self.ol_tree.query_nearest(pt, max_distance=0.02)[:1]]
        return [d["code"] for d in self.districts if d.get("bbox")
                and d["bbox"][0] <= lng <= d["bbox"][2] and d["bbox"][1] <= lat <= d["bbox"][3]][:1]

    def codes_for_bbox(self, b: list[float]) -> list[str]:
        """Districts in the view, nearest centre first so the view's own district loads first."""
        if self.mode == "single":
            return ["all"]
        if self.ol_tree is not None:
            hit = {self.ol_codes[i] for i in self.ol_tree.query(box(*b), predicate="intersects")}
            out = [d for d in self.districts if d["code"] in hit]
        else:
            out = [d for d in self.districts if d.get("bbox")
                   and d["bbox"][2] >= b[0] and d["bbox"][0] <= b[2] and d["bbox"][3] >= b[1] and d["bbox"][1] <= b[3]]
        cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
        out.sort(key=lambda d: ((d["bbox"][0] + d["bbox"][2]) / 2 - cx) ** 2 + ((d["bbox"][1] + d["bbox"][3]) / 2 - cy) ** 2)
        return [d["code"] for d in out]

    def store(self, code: str) -> Store | None:
        """The district's plots, loading them if needed; concurrent callers wait for a single load."""
        with self.lock:
            s = self.loaded.get(code)
            if s:
                self.loaded.move_to_end(code)
                return s
            ev = self.loading.get(code)
            mine = ev is None
            if mine:
                ev = self.loading[code] = threading.Event()
        if not mine:
            ev.wait(LOAD_WAIT_S)
            return self.loaded.get(code)
        try:
            with self.load_slot:
                d_data = getattr(self, "dist_data", {}).get(code, self.data)
                rw = getattr(self, "shared_roads_map", {}).get(d_data) or self.shared_roads
                s = Store(self.num[code], code, getattr(self, "dist_folder", {}).get(code, os.path.join(self.dist_dir, code)),
                          d_data, rw, state=getattr(self, "dist_state", {}).get(code, "TN"))
                with self.lock:
                    self.loaded[code] = s
                    while len(self.loaded) > self.max_loaded:
                        old, _ = self.loaded.popitem(last=False)
                        print(f"[map] unloaded district {old} (keeping {self.max_loaded} in memory)", flush=True)
            return s
        finally:
            with self.lock:
                self.loading.pop(code, None)
            ev.set()

    def villages(self, code: str) -> Villages:
        if self.mode == "single":
            return self.villages_all
        with self.lock:
            v = self.vloaded.get(code)
            if v:
                self.vloaded.move_to_end(code)
                return v
        with self.vload_slot:
            with self.lock:                         # another request may have loaded it while this one waited
                v = self.vloaded.get(code)
            if v is None:
                v = Villages(os.path.join(getattr(self, "dist_folder", {}).get(code, os.path.join(self.dist_dir, code)), "villages.geojson"))
                with self.lock:
                    self.vloaded[code] = v
                    while len(self.vloaded) > MAX_VILLAGE_SETS:
                        self.vloaded.popitem(last=False)
        return v

    def loaded_codes(self) -> list[str]:
        return list(self.loaded)
