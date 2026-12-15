"""The map server speed and memory changes keep every answer the same.

Covers: exact vectorised rounding, /api/parcels built as text, gzip, the cached zoomed-out outlines, skipping
requests the browser cancelled, the worker pool, the data cache (geo_cache), lazily decoded layers, plot
attributes as columns, the survey index, district caches and batched corridor overlaps.
"""
import gzip
import json
import os
import socket
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import ThreadingHTTPServer

import _targets
import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
import pytest
import shapely
from shapely.geometry import LineString, Point, box, mapping

import geo_cache
import parcel_store
import roads
from environment import WaterBodies, load_fc


@pytest.fixture(scope="module")
def app():
    return _targets.load("map_app")


# ---------------------------------------------------------------- exact rounding

def test_round6_matches_python_round_including_ties(app):
    rng = np.random.default_rng(3)
    ties = np.array([float(f"{v:.7f}") for v in (np.round(78 + rng.random(50_000), 6) + 5e-7).tolist()])
    values = np.concatenate([ties, 70 + rng.random(50_000) * 20, -(rng.random(5000) * 90), [0.0, 1e-7, 5e-7, -5e-7]])
    assert (app._round6(values) == np.array([round(v, 6) for v in values.tolist()])).all()
    two_d = values[:1000].reshape(-1, 2)                 # shapely.transform passes (n, 2) coordinate arrays
    assert (app._round6(two_d) == np.array([[round(a, 6), round(b, 6)] for a, b in two_d.tolist()])).all()


def test_np_round_alone_would_be_wrong_on_a_tie():
    assert np.round(78.7451085, 6) != round(78.7451085, 6)        # why _round6 exists


def test_round_geoms_matches_the_old_json_round_trip_on_tie_coordinates(app):
    shapes = [box(78.7451085, 10.5087655, 78.7461085, 10.5097655), LineString([(78.1234565, 10.0000005), (78.2, 10.1)])]
    old = [json.loads(json.dumps(mapping(g)), parse_float=lambda x: round(float(x), 6)) for g in shapes]
    assert app.round_geoms(shapes) == old


# ---------------------------------------------------------------- /api/parcels as text

def test_parcels_is_valid_json_with_the_same_fields(app):
    body = app.parcels_in([78.745, 10.507, 78.749, 10.511])
    assert isinstance(body, app.RawJSON)
    fc = json.loads(body)
    assert fc["type"] == "FeatureCollection" and fc["truncated"] is False and fc["features"]
    f = fc["features"][0]
    assert set(f) == {"type", "id", "properties", "geometry"} and set(f["properties"]) == {"s", "v", "rw"}
    assert isinstance(f["properties"]["s"], str) and f["properties"]["rw"] in (0, 1, 2)


def test_parcels_limit_marks_the_answer_truncated(app):
    fc = json.loads(app.parcels_in([78.745, 10.507, 78.749, 10.511], limit=3))
    assert len(fc["features"]) == 3 and fc["truncated"] is True


def test_parcels_outside_the_state_is_an_empty_collection(app):
    assert json.loads(app.parcels_in([0.0, 0.0, 0.01, 0.01])) == {"type": "FeatureCollection", "features": [],
                                                                   "truncated": False}


def test_js_values_escape_like_json(app):
    assert app._js('12/"A"\\ தமிழ்') == json.dumps('12/"A"\\ தமிழ்', ensure_ascii=False)
    assert app._js(None) == "null" and app._js(7) == "7"


# ---------------------------------------------------------------- HTTP: gzip, outlines, cancelled requests, pool

@pytest.fixture(scope="module")
def server(app):
    srv = ThreadingHTTPServer(("127.0.0.1", 0), app.H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_address[1]}"
    srv.shutdown()


def _get(url, gz=False):
    req = urllib.request.Request(url, headers={"Accept-Encoding": "gzip"} if gz else {})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, r.read(), r.headers
    except urllib.error.HTTPError as e:
        return e.code, e.read(), e.headers


@pytest.mark.parametrize("path", ["/api/roads", "/api/parcels?bbox=78.745,10.507,78.749,10.511", "/api/meta"])
def test_gzip_when_accepted_and_the_same_content(server, path):
    _, plain, h1 = _get(server + path)
    _, zipped, h2 = _get(server + path, gz=True)
    assert h1.get("Content-Encoding") is None and h2["Content-Encoding"] == "gzip"
    assert gzip.decompress(zipped) == plain and len(zipped) < len(plain)
    assert h2["Vary"] == "Accept-Encoding" and int(h2["Content-Length"]) == len(zipped)


def test_small_answers_are_not_gzipped(server):
    status, body, h = _get(server + "/api/villages?q=zzzzzz", gz=True)
    assert status == 200 and body == b"[]" and h.get("Content-Encoding") is None


def test_roads_gzip_is_compressed_once(app, server):
    app._gzipped.cache_clear()
    for _ in range(3):
        _get(server + "/api/roads", gz=True)
    assert app._gzipped.cache_info().misses == 1 and app._gzipped.cache_info().hits >= 2


def test_zoomed_out_outlines_are_the_district_outlines_encoded_once(app, server):
    if app.REG.mode != "statewide":
        pytest.skip("district outlines exist in statewide mode only")
    app.outlines_body.cache_clear()
    status, body, _ = _get(server + "/api/villagegeo?bbox=76,8,81,14&z=7")
    _get(server + "/api/villagegeo?bbox=77,9,80,13&z=6")
    assert status == 200 and json.loads(body) == app.REG.outlines
    assert app.outlines_body.cache_info().misses == 1


@pytest.mark.parametrize("q", ["bbox=1,2,3&z=7", "z=7", "bbox=1,2,3,4&z=abc"])
def test_outlines_still_reject_bad_parameters(server, q):
    status, body, _ = _get(server + "/api/villagegeo?" + q)
    assert status == 400 and json.loads(body)["detail"].startswith("Bad request")


class _Conn:
    def __init__(self, sock):
        self.connection = sock


def test_client_gone_detects_a_closed_browser(app):
    a, b = socket.socketpair()
    try:
        assert app.H._client_gone(_Conn(a)) is False                 # open, nothing sent
        b.sendall(b"GET /next HTTP/1.1\r\n")                          # a pipelined request is not a hang-up
        assert app.H._client_gone(_Conn(a)) is False
        assert a.recv(100)
        b.close()
        assert app.H._client_gone(_Conn(a)) is True
    finally:
        a.close()


def test_a_cancelled_request_is_not_computed(app, monkeypatch):
    calls = []
    monkeypatch.setitem(app.ROUTES, "/api/parcels", lambda q: calls.append(q) or {"x": 1})
    monkeypatch.setattr(app.H, "_client_gone", lambda self: True)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), app.H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        s = socket.create_connection(srv.server_address)
        s.sendall(b"GET /api/parcels?bbox=1,2,3,4 HTTP/1.1\r\nHost: x\r\n\r\n")
        s.settimeout(10)
        assert s.recv(100) == b""                                      # closed without an answer
        s.close()
        assert calls == []
    finally:
        srv.shutdown()
        srv.server_close()


def test_worker_pool_serves_concurrent_requests_on_a_fixed_number_of_threads(app):
    srv = app.PooledHTTPServer(("127.0.0.1", 0), app.H, workers=4)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    try:
        with ThreadPoolExecutor(12) as ex:
            results = list(ex.map(lambda _: _get(base + "/api/villages?q=pudu")[0], range(24)))
        assert results == [200] * 24
        assert len({t.name for t in threading.enumerate() if t.name.startswith("http")}) <= 4
    finally:
        srv.shutdown()
        srv.server_close()


def test_worker_count_has_a_floor(monkeypatch):
    monkeypatch.setenv("HTTP_WORKERS", "1")
    import importlib
    src = open(os.path.join(_targets.REPO, "server.py"), encoding="utf-8").read()
    assert 'max(4, int(os.environ.get("HTTP_WORKERS", "32")))' in src
    del importlib


# ---------------------------------------------------------------- geo_cache

def _src(tmp_path, text="a"):
    p = tmp_path / "src.txt"
    p.write_text(text, encoding="utf-8")
    return str(p)


def test_cache_builds_once_then_reads(tmp_path):
    src, calls = _src(tmp_path), []

    def build():
        calls.append(1)
        return {"g:shape": [Point(1, 2), None], "j:props": [{"name": "தமிழ்", "n": 1}, None]}

    a = geo_cache.load(str(tmp_path), "t", [src], build, key="k")
    b = geo_cache.load(str(tmp_path), "t", [src], build, key="k")
    assert calls == [1]
    assert b["g:shape"][0].equals(Point(1, 2)) and b["g:shape"][1] is None
    assert b["j:props"] == [{"name": "தமிழ்", "n": 1}, None] == a["j:props"]
    assert os.path.exists(geo_cache.cache_file(str(tmp_path), "t"))
    assert not os.path.exists(geo_cache.cache_file(str(tmp_path), "t") + ".tmp")


def test_cache_rebuilds_when_the_source_or_key_changes(tmp_path):
    src, calls = _src(tmp_path), []
    build = lambda: calls.append(1) or {"j:v": [len(calls)]}  # noqa: E731
    geo_cache.load(str(tmp_path), "t", [src], build, key="k")
    _src(tmp_path, "changed source, other size")
    assert geo_cache.load(str(tmp_path), "t", [src], build, key="k")["j:v"] == [2]
    assert geo_cache.load(str(tmp_path), "t", [src], build, key="other")["j:v"] == [3]
    assert geo_cache.load(str(tmp_path), "t", [src], build, key="other")["j:v"] == [3]
    assert len(calls) == 3


def test_cache_off_never_writes(tmp_path, monkeypatch):
    monkeypatch.setenv("GEO_CACHE", "off")
    src = _src(tmp_path)
    out = geo_cache.load(str(tmp_path), "t", [src], lambda: {"j:v": [1]})
    assert out == {"j:v": [1]} and not os.path.exists(geo_cache.cache_file(str(tmp_path), "t"))


def test_unwritable_cache_still_returns_the_data(tmp_path, monkeypatch):
    def fail(*a):
        raise OSError("read-only disk")

    monkeypatch.setattr(geo_cache, "_write", fail)
    src = _src(tmp_path)
    assert geo_cache.load(str(tmp_path), "t", [src], lambda: {"j:v": [1]}) == {"j:v": [1]}
    raw = geo_cache.load(str(tmp_path), "t", [src], lambda: {"g:s": [Point(0, 0)], "j:v": [{"a": 1}]}, raw=True)
    assert shapely.from_wkb(raw["g:s"][0]).equals(Point(0, 0)) and json.loads(raw["j:v"][0]) == {"a": 1}


def test_raw_mode_returns_stored_bytes_and_text(tmp_path):
    src = _src(tmp_path)
    build = lambda: {"g:s": [Point(3, 4)], "j:v": [{"a": 1}]}  # noqa: E731
    for _ in range(2):                                    # after a fresh build and from the cache
        raw = geo_cache.load(str(tmp_path), "r", [src], build, raw=True)
        assert isinstance(raw["g:s"][0], bytes) and json.loads(raw["j:v"][0]) == {"a": 1}


def test_cache_rejects_a_column_without_a_kind(tmp_path):
    with pytest.raises(ValueError):
        geo_cache._write(str(tmp_path / "x.parquet"), {"plain": [1]}, "k")


def test_missing_source_is_part_of_the_key(tmp_path):
    assert "missing" in geo_cache._stamp([str(tmp_path / "nope.geojson")])


# ---------------------------------------------------------------- layers through the cache

def _fc_file(tmp_path, geoms, name="layer.geojson", extra=None):
    fc = {"type": "FeatureCollection", "source": "test", **(extra or {}),
          "features": [{"type": "Feature", "geometry": mapping(g), "properties": {"name": f"f{i}", "kind": "tank"}}
                       for i, g in enumerate(geoms)]}
    p = tmp_path / name
    p.write_text(json.dumps(fc), encoding="utf-8")
    return str(p)


SHAPES = [box(0, 0, 1, 1), box(2, 2, 3, 3), LineString([(0, 5), (5, 5)]),
          shapely.Polygon([(0, 0), (2, 2), (2, 0), (0, 2)])]                      # a bow-tie, repaired


def test_cached_layer_equals_parsing_the_file(tmp_path, monkeypatch):
    path = _fc_file(tmp_path, SHAPES)
    want = load_fc._parse_fc(path)
    monkeypatch.setattr(load_fc, "CACHE_MIN_BYTES", 0)
    for _ in range(2):                                   # build, then read the cache
        geoms, props, meta = load_fc._read_fc(path)
        assert [g.wkb for g in geoms] == [g.wkb for g in want[0]] and props == want[1] and meta == want[2]


def test_cached_empty_layer_keeps_its_fields(tmp_path, monkeypatch):
    path = _fc_file(tmp_path, [], extra={"source": "empty source"})
    monkeypatch.setattr(load_fc, "CACHE_MIN_BYTES", 0)
    for _ in range(2):
        assert load_fc._read_fc(path) == ([], [], {"source": "empty source"})
        assert load_fc.read_fc_lazy(path)[:3] == ([], [], None)


def test_lazy_layer_gives_the_same_shapes_props_and_candidates(tmp_path, monkeypatch):
    path = _fc_file(tmp_path, SHAPES)
    geoms, props, _ = load_fc._parse_fc(path)
    eager_tree = shapely.STRtree(geoms)
    monkeypatch.setattr(load_fc, "CACHE_MIN_BYTES", 0)
    lg, lp, tree, meta = load_fc.read_fc_lazy(path)
    assert len(lg) == len(geoms) and [g.wkb for g in lg] == [g.wkb for g in geoms] and list(lp) == props
    assert meta["source"] == "test"
    for window in (box(0.5, 0.5, 2.5, 2.5), box(4, 4, 6, 6), box(10, 10, 11, 11)):
        assert sorted(tree.query(window).tolist()) == sorted(eager_tree.query(window).tolist())


def test_lazy_water_layer_checks_exactly_like_the_eager_one(tmp_path, monkeypatch):
    from environment import _m_per_deg_geodetic
    ky, kx = _m_per_deg_geodetic(10.5)
    at = lambda e, n: (78.75 + e / kx, 10.5 + n / ky)  # noqa: E731
    plot = box(*at(-50, -50), *at(50, 50))
    ponds = [box(*at(80, -10), *at(90, 10)), box(*at(350, -10), *at(360, 10)), box(*at(-20, -20), *at(20, 20)),
             LineString([at(-300, 60), at(300, 60)])]
    (tmp_path / "water_bodies.geojson").write_text(json.dumps({"type": "FeatureCollection", "source": "w", "features": [
        {"type": "Feature", "geometry": mapping(g), "properties": {"name": f"w{i}", "kind": "tank"}}
        for i, g in enumerate(ponds)]}), encoding="utf-8")
    eager = WaterBodies(str(tmp_path)).check(plot)
    monkeypatch.setattr(load_fc, "CACHE_MIN_BYTES", 0)
    lazy_layer = WaterBodies(str(tmp_path))
    assert isinstance(lazy_layer.geoms, load_fc._Lazy)
    assert lazy_layer.check(plot) == eager and eager["status"] == "inside"


# ---------------------------------------------------------------- plot attributes as columns, survey index

def test_rows_columns_give_the_same_rows_as_a_list_of_dicts():
    t = pa.table({"lgd_village_code": ["639259", "639259", None, "1"], "survey_number": ["148", "148", "2", "3"],
                  "sub_division": ["1A", None, "", "2"], "is_fmb": [True, False, None, True],
                  "count": pa.array([1, 2, 3, 4], type=pa.int64())})
    rows = parcel_store.Rows(t)
    assert len(rows) == 4 and list(rows) == t.to_pylist() and rows[2] == t.to_pylist()[2]
    assert rows.value(1, "survey_number") == "148" and rows.value(2, "lgd_village_code") is None
    assert rows.column("sub_division") == ["1A", None, "", "2"] and rows.column("is_fmb") == [True, False, None, True]


def test_survey_index_keeps_single_plots_as_ints_but_answers_lists():
    ix = parcel_store.SurveyIndex()
    ix.add(("V", "148"), 5)
    ix.add(("V", "148/1"), 6)
    ix.add(("V", "148/1"), 9)
    assert dict.get(ix, ("V", "148")) == 5
    assert ix.get(("V", "148")) == [5] and ix.get(("V", "148/1")) == [6, 9]
    assert ix.get(("V", "999")) is None and ix.get(("V", "999"), []) == []


# ---------------------------------------------------------------- district store and its cache

def _district(tmp_path, n=6):
    folder = tmp_path / "districts" / "900"
    folder.mkdir(parents=True)
    plots = [box(78.75 + i * 0.001, 10.5, 78.7509 + i * 0.001, 10.5009) for i in range(n)]
    plots.append(shapely.Polygon([(78.8, 10.5), (78.801, 10.501), (78.801, 10.5), (78.8, 10.501)]))   # bow-tie
    pq.write_table(pa.table({
        "lgd_district_code": ["9"] * len(plots), "lgd_taluk_code": ["91"] * len(plots),
        "lgd_village_code": ["V1"] * (len(plots) - 1) + ["V2"],
        "survey_number": [str(100 + i) for i in range(len(plots) - 2)] + ["100", "7"],
        "sub_division": ["1"] + [None] * (len(plots) - 1), "is_fmb": [True] * len(plots),
        "geometry": [g.wkb for g in plots]}), folder / "parcels.parquet")
    road = LineString([(78.7505, 10.49), (78.7505, 10.51)])                     # crosses the first plot
    (tmp_path / "highways.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": {"name": "NH T"}, "geometry": mapping(road)}]}), encoding="utf-8")
    return folder


def test_store_loads_from_its_cache_with_the_same_content(tmp_path, monkeypatch):
    folder = _district(tmp_path)
    shared = roads.RoadWidening(str(tmp_path), [], [], shapely.STRtree([]))
    first = parcel_store.Store(1, "900", str(folder), str(tmp_path), shared)
    assert os.path.exists(geo_cache.cache_file(str(tmp_path), "plots_900"))
    monkeypatch.setattr(roads.RoadWidening, "_corridor_hits", lambda *a: pytest.fail("must come from the cache"))
    second = parcel_store.Store(1, "900", str(folder), str(tmp_path), shared)
    assert [g.wkb for g in second.geoms] == [g.wkb for g in first.geoms]
    assert second.rw.hits == first.rw.hits and 0 in first.rw.hits and first.rw.hits[0][0]["road"] == "NH T"
    assert list(second.rows) == list(first.rows) and dict(second.by_vs) == dict(first.by_vs)
    assert all(shapely.is_valid(second.geoms))                                   # the bow-tie was repaired
    assert second.by_vs.get(("V1", "100")) == [0, 5] and second.by_vs.get(("V1", "100/1")) == [0]  # plot 5 is survey 100 too
    assert second.by_vs.get(("V2", "7")) == [6] and second.rw.flag(0) == 1 and second.rw.flag(3) == 0


def test_store_cache_is_rebuilt_when_the_highways_change(tmp_path):
    folder = _district(tmp_path)
    shared = roads.RoadWidening(str(tmp_path), [], [], shapely.STRtree([]))
    assert 0 in parcel_store.Store(1, "900", str(folder), str(tmp_path), shared).rw.hits
    far = LineString([(79.5, 10.0), (79.5, 10.1)])
    (tmp_path / "highways.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": {"name": "NH far"}, "geometry": mapping(far)}]}), encoding="utf-8")
    shared = roads.RoadWidening(str(tmp_path), [], [], shapely.STRtree([]))
    assert parcel_store.Store(1, "900", str(folder), str(tmp_path), shared).rw.hits == {}


def _scalar_hits(rw, geoms, tree):
    """The one-plot-at-a-time version the batched _corridor_hits replaced."""
    hits = {}
    for name, line, c60, c45, c60_deg in rw._buffers:
        for i in tree.query(c60_deg, predicate="intersects"):
            pm = roads.to_m(geoms[i])
            a60 = pm.intersection(c60).area
            if a60 < 1:
                continue
            hits.setdefault(int(i), []).append({"road": name, "distance_m": round(pm.distance(line), 1),
                                                "area_60_m2": round(a60, 1), "area_45_m2": round(pm.intersection(c45).area, 1),
                                                "pct_60": round(100 * a60 / pm.area, 1) if pm.area else 0})
    return hits


def test_batched_corridor_overlaps_equal_the_one_by_one_version(tmp_path):
    rng = np.random.default_rng(5)
    plots = np.array([box(x, y, x + 0.0004, y + 0.0004)
                      for x, y in zip(78.7495 + rng.random(300) * 0.002, 10.49 + rng.random(300) * 0.02)], dtype=object)
    _district(tmp_path)
    rw = roads.RoadWidening(str(tmp_path), [], [], shapely.STRtree([]))
    tree = shapely.STRtree(plots)
    batched = rw._corridor_hits(plots, tree)
    assert batched and batched == _scalar_hits(rw, plots, tree)


def test_road_corridors_come_from_the_cache_the_second_time(tmp_path, monkeypatch):
    _district(tmp_path)
    first = roads.RoadWidening(str(tmp_path), [], [], shapely.STRtree([]))
    monkeypatch.setattr(shapely.LineString, "buffer", lambda *a, **k: pytest.fail("buffers must come from the cache"))
    second = roads.RoadWidening(str(tmp_path), [], [], shapely.STRtree([]))
    assert second.corridor_fc == first.corridor_fc
    assert [b[2].wkb for b in second._buffers] == [b[2].wkb for b in first._buffers]


# ---------------------------------------------------------------- village outlines load once

def test_village_outlines_load_once_under_concurrent_requests(monkeypatch):
    loads = []

    class SlowVillages:
        def __init__(self, path):
            loads.append(path)
            time.sleep(0.2)

    monkeypatch.setattr(parcel_store, "Villages", SlowVillages)
    reg = parcel_store.Registry.__new__(parcel_store.Registry)
    from collections import OrderedDict
    reg.mode, reg.dist_dir, reg.lock = "statewide", "x", threading.Lock()
    reg.vloaded, reg.vload_slot = OrderedDict(), threading.Lock()
    with ThreadPoolExecutor(8) as ex:
        got = list(ex.map(lambda _: reg.villages("574"), range(8)))
    assert len(loads) == 1 and all(v is got[0] for v in got)


# ---------------------------------------------------------------- memory: OpenBLAS, roads bytes only, lazy power lines

def test_server_limits_openblas_to_one_thread_before_numpy_loads():
    src = open(os.path.join(_targets.REPO, "server.py"), encoding="utf-8").read()
    assert src.index('os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")') < src.index("import numpy")
    assert src.index('os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")') < src.index("import shapely")


def test_roads_answer_survives_dropping_the_python_copies(app):
    assert app.ROADS.highways == [] and app.ROADS.corridor_fc["features"] == []
    body = json.loads(app.roads_body())
    assert body["highways"]["features"] and body["corridors"]["features"]
    assert len(body["corridors"]["features"]) == len(app.ROADS._buffers) == len(app.ROADS.lines_m)


def test_lazy_power_lines_check_exactly_like_the_eager_ones(tmp_path, monkeypatch):
    from environment import PowerLines
    from environment import _m_per_deg_geodetic
    ky, kx = _m_per_deg_geodetic(10.5)
    at = lambda e, n: (78.75 + e / kx, 10.5 + n / ky)  # noqa: E731
    plot = box(*at(-50, -50), *at(50, 50))
    feats = [(LineString([at(-500, 0), at(500, 0)]), {"kind": "line", "kv": 110, "name": "crosses"}),
             (LineString([at(-500, 70), at(500, 70)]), {"kind": "line", "kv": 230, "name": "corridor"}),
             (LineString([at(-500, 95), at(500, 95)]), {"kind": "minor_line", "kv": 11, "name": "near"}),
             (Point(at(10, 10)), {"kind": "tower"})]
    (tmp_path / "power_lines.geojson").write_text(json.dumps({"type": "FeatureCollection", "source": "p", "features": [
        {"type": "Feature", "geometry": mapping(g), "properties": p} for g, p in feats]}), encoding="utf-8")
    eager = PowerLines(str(tmp_path))
    want, want_stats = eager.check(plot), eager.stats()
    monkeypatch.setattr(load_fc, "CACHE_MIN_BYTES", 0)
    lazy = PowerLines(str(tmp_path))
    assert isinstance(lazy.geoms, load_fc._Lazy)
    assert lazy.check(plot) == want and lazy.stats() == want_stats and lazy.source == "p"
    assert want["status"] == "crosses" and want["towers_on_plot"] == 1
