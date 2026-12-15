"""TASMAC shop distance: the metric, the operating-shop rules, the plain-language warnings and the data file.

The unit tests build a small shop list in a temporary folder, so they do not depend on the harvested data. The tests at the end read the real data/tasmac_shops.json (and the demo plot) and skip when it has not been built.
"""
import json
import math
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import _targets
import environment
import pytest
from environment import TasmacShops, _m_per_deg_geodetic
from shapely.geometry import box

LAT0, LON0 = 10.5, 78.7   # near Pudukkottai


def metres(east, north, lat0=LAT0, lon0=LON0):
    """(lon, lat) of the point this many metres east and north of (lon0, lat0)."""
    ky, kx = _m_per_deg_geodetic(lat0)
    return lon0 + east / kx, lat0 + north / ky


def plot(half=100.0):
    """A square plot, 2 * half metres wide, centred on (LON0, LAT0)."""
    w, s = metres(-half, -half)
    e, n = metres(half, half)
    return box(w, s, e, n)


def shop(no, east, north, status="trading", conf="ok", why=None, district="Pudukkottai", taluk="Iluppur"):
    lon, lat = metres(east, north)
    return {"no": no, "district": district, "taluk": taluk, "address": f"Test road {no}", "lat": lat, "lon": lon,
            "status": status, "mall": False, "src": "official", "why": why or [], "taluk_check": "ok",
            "address_check": "n/a", "conf": conf}


def build(tmp_path, shops, ledger=True):
    """Write a shop file the way tools/build_tasmac.py does. ledger=False is a build made with --no-mirror."""
    sources = {"official_fetched_at": "2026-01-01T00:00:00+00:00",
               "mirror": "TASMAC Ledger by Reclaim Chennai" if ledger else None}
    meta = {"built_at": "2026-01-01T00:00:00+00:00", "sources": sources}
    (tmp_path / "tasmac_shops.json").write_text(json.dumps({"meta": meta, "shops": shops}), encoding="utf-8")
    return TasmacShops(str(tmp_path))


def vincenty_m(lat1, lon1, lat2, lon2):
    """Distance on the WGS84 ellipsoid by Vincenty's inverse formula: a different method from the one under test."""
    a, f = 6378137.0, 1 / 298.257223563
    b = (1 - f) * a
    big_l = math.radians(lon2 - lon1)
    u1 = math.atan((1 - f) * math.tan(math.radians(lat1)))
    u2 = math.atan((1 - f) * math.tan(math.radians(lat2)))
    su1, cu1, su2, cu2 = math.sin(u1), math.cos(u1), math.sin(u2), math.cos(u2)
    lam = big_l
    sigma = sin_s = cos_s = cos2_a = cos_2sm = 0.0
    for _ in range(200):
        sl, cl = math.sin(lam), math.cos(lam)
        sin_s = math.hypot(cu2 * sl, cu1 * su2 - su1 * cu2 * cl)
        cos_s = su1 * su2 + cu1 * cu2 * cl
        sigma = math.atan2(sin_s, cos_s)
        sin_a = cu1 * cu2 * sl / sin_s
        cos2_a = 1 - sin_a ** 2
        cos_2sm = cos_s - 2 * su1 * su2 / cos2_a if cos2_a else 0.0
        c = f / 16 * cos2_a * (4 + f * (4 - 3 * cos2_a))
        new = big_l + (1 - c) * f * sin_a * (sigma + c * sin_s * (cos_2sm + c * cos_s * (-1 + 2 * cos_2sm ** 2)))
        done = abs(new - lam) < 1e-12
        lam = new
        if done:
            break
    u_sq = cos2_a * (a * a - b * b) / (b * b)
    big_a = 1 + u_sq / 16384 * (4096 + u_sq * (-768 + u_sq * (320 - 175 * u_sq)))
    big_b = u_sq / 1024 * (256 + u_sq * (-128 + u_sq * (74 - 47 * u_sq)))
    d_sigma = big_b * sin_s * (cos_2sm + big_b / 4 * (cos_s * (-1 + 2 * cos_2sm ** 2)
                                                      - big_b / 6 * cos_2sm * (-3 + 4 * sin_s ** 2) * (-3 + 4 * cos_2sm ** 2)))
    return b * big_a * (sigma - d_sigma)



def test_not_loaded_without_a_data_file(tmp_path):
    t = TasmacShops(str(tmp_path))
    assert t.check(plot())["status"] == "not_loaded"
    assert "not loaded" in t.stats()
    assert t.in_bbox([0, 0, 1, 1]) == {"type": "FeatureCollection", "features": [], "truncated": False}


def test_distance_is_measured_from_the_plot_boundary_not_its_centre(tmp_path):
    t = build(tmp_path, [shop("1", 500, 0)])          # 500 m east of the centre; the plot edge is 100 m east of it
    n = t.check(plot(100))["nearest"]
    assert n["distance_m"] == 400
    assert n["direction"] == "east"


def test_distance_is_rounded_to_ten_metres(tmp_path):
    t = build(tmp_path, [shop("1", 100 + 123, 0)])    # 123 m beyond the plot edge
    assert t.check(plot(100))["nearest"]["distance_m"] == 120


@pytest.mark.parametrize("east,north", [(1000, 0), (0, -3000), (4000, 4000), (-12000, 6000), (20000, -15000)])
def test_distance_agrees_with_an_independent_ellipsoid_formula(tmp_path, east, north):
    tiny = plot(1.0)                                  # a 2 m plot: boundary distance is the centre distance within 1.5 m
    t = build(tmp_path, [shop("1", east, north)])
    got = t.check(tiny)["nearest"]["distance_m"]
    s = t.shops[0]
    want = vincenty_m(LAT0, LON0, s["lat"], s["lon"])
    assert abs(got - want) <= 6.5                     # 5 m rounding + 1.5 m plot size


@pytest.mark.parametrize("east,north,name", [(500, 0, "east"), (500, 500, "north-east"), (0, 500, "north"),
                                             (-500, 500, "north-west"), (-500, 0, "west"), (-500, -500, "south-west"),
                                             (0, -500, "south"), (500, -500, "south-east")])
def test_direction_is_the_compass_point_from_the_plot(tmp_path, east, north, name):
    t = build(tmp_path, [shop("1", east, north)])
    assert t.check(plot(50))["nearest"]["direction"] == name


def test_shop_inside_the_plot_has_no_distance_or_line(tmp_path):
    t = build(tmp_path, [shop("1", 10, 10)])
    n = t.check(plot(100))["nearest"]
    assert n["on_plot"] is True and n["distance_m"] == 0 and n["direction"] == ""
    assert "link" not in n


def test_line_runs_from_the_plot_boundary_to_the_shop(tmp_path):
    t = build(tmp_path, [shop("1", 500, 0)])
    n = t.check(plot(100))["nearest"]
    (lon_a, lat_a), (lon_b, lat_b) = n["link"]
    assert (lon_b, lat_b) == pytest.approx((n["lon"], n["lat"]), abs=1e-6)
    ky, kx = _m_per_deg_geodetic(LAT0)
    assert (lon_a - LON0) * kx == pytest.approx(100, abs=0.5)    # on the east edge of the plot
    assert (lat_a - LAT0) * ky == pytest.approx(0, abs=0.5)



def test_only_trading_shops_count_as_operating(tmp_path):
    t = build(tmp_path, [shop("closed", 150, 0, status="closed"), shop("stopped", 160, 0, status="not_trading"),
                         shop("unknown", 170, 0, status="unknown"), shop("open", 900, 0)])
    r = t.check(plot(100))
    assert r["nearest"]["no"] == "open" and r["nearest"]["distance_m"] == 800
    assert r["within"] == {"500": 0, "1000": 1, "2000": 1, "5000": 1}
    assert r["other"]["within_1000"] == 3
    assert r["other"]["nearest"]["no"] == "closed"


def test_without_the_ledger_every_shop_not_marked_closed_counts_as_operating(tmp_path):
    """A --no-mirror build has no trading flags. Counting none of the shops as operating would tell every plot that nothing is near, so everything not marked closed counts, and the note says so."""
    ghost = {**shop("9", 0, 0, status="unknown"), "lat": None, "lon": None, "conf": "none", "why": ["no_fix"]}
    t = build(tmp_path, [shop("closed", 150, 0, status="closed"), shop("unknown", 300, 0, status="unknown"),
                         shop("open", 600, 0, status="trading"), ghost], ledger=False)
    r = t.check(plot(100), "Pudukkottai")
    assert [s["no"] for s in r["nearby"]] == ["unknown", "open"]
    assert r["other"]["within_1000"] == 1 and r["other"]["nearest"]["no"] == "closed"
    assert "not available" in r["note"] and "not available" in t.stats()
    assert r["unlocated_trading_in_district"] == 1


def test_a_normal_build_leaves_out_shops_of_unknown_status_and_says_nothing_extra(tmp_path):
    t = build(tmp_path, [shop("unknown", 300, 0, status="unknown"), shop("open", 600, 0)])
    r = t.check(plot(100))
    assert [s["no"] for s in r["nearby"]] == ["open"] and "not available" not in r["note"]


def test_nearest_list_is_sorted_and_capped_at_five(tmp_path):
    t = build(tmp_path, [shop(str(i), 100 + 100 * i, 0) for i in range(8, 0, -1)])
    r = t.check(plot(100))
    assert [s["no"] for s in r["nearby"]] == ["1", "2", "3", "4", "5"]
    assert [s["distance_m"] for s in r["nearby"]] == [100, 200, 300, 400, 500]
    assert r["within"] == {"500": 5, "1000": 8, "2000": 8, "5000": 8}


def test_nothing_is_reported_beyond_fifty_kilometres(tmp_path):
    t = build(tmp_path, [shop("1", 60_000, 0)])
    r = t.check(plot())
    assert r["status"] == "none_near" and r["nearest"] is None and r["nearby"] == []
    assert r["within"] == {"500": 0, "1000": 0, "2000": 0, "5000": 0}


def test_trading_shops_without_a_position_are_counted_per_district(tmp_path):
    ghost = {**shop("9", 0, 0), "lat": None, "lon": None, "conf": "none", "why": ["no_fix"]}
    closed_ghost = {**ghost, "no": "10", "status": "closed"}
    t = build(tmp_path, [ghost, closed_ghost, shop("1", 500, 0)])
    assert t.check(plot(), "Pudukkottai")["unlocated_trading_in_district"] == 1
    assert t.check(plot(), "Chennai")["unlocated_trading_in_district"] == 0
    assert len(t.shops) == 1                         # a shop without a position can never be measured



def test_doubtful_position_is_flagged_in_plain_words(tmp_path):
    t = build(tmp_path, [shop("1", 400, 0, conf="check", why=["far_from_its_taluk"])])
    r = t.check(plot(100))
    assert r["uncertain"] == 1
    assert r["nearest"]["conf"] == "check"
    assert r["nearest"]["warn"] == [environment.TASMAC_WHY["far_from_its_taluk"]]
    assert "far_from_its_taluk" not in r["nearest"]["warn"][0]


def test_confident_shop_carries_no_warning(tmp_path):
    t = build(tmp_path, [shop("1", 400, 0, conf="ok", why=["taluk_label_differs"])])
    r = t.check(plot(100))
    assert r["nearest"]["warn"] == [] and r["uncertain"] == 0


def test_every_warning_code_the_build_tool_writes_has_plain_words():
    import re
    src = (_targets.REPO / "tools" / "build_tasmac.py").read_text(encoding="utf-8")
    codes = set(re.findall(r'why\.append\("([a-z_]+)"\)', src)) | set(re.findall(r'"why": \["([a-z_]+)"', src))
    assert codes, "found no warning codes in tools/build_tasmac.py"
    assert codes <= set(environment.TASMAC_WHY), sorted(codes - set(environment.TASMAC_WHY))



def test_map_layer_points_and_truncation(tmp_path, monkeypatch):
    t = build(tmp_path, [shop(str(i), 100 * i, 0) for i in range(5)])
    w, s = metres(-10, -10)
    e, n = metres(10_000, 10)
    fc = t.in_bbox([w, s, e, n])
    assert len(fc["features"]) == 5 and fc["truncated"] is False
    f = fc["features"][0]
    assert f["geometry"]["type"] == "Point" and set(f["properties"]) == {"no", "status", "conf", "taluk"}
    monkeypatch.setattr(TasmacShops, "MAP_LIMIT", 2)
    fc = t.in_bbox([w, s, e, n])
    assert len(fc["features"]) == 2 and fc["truncated"] is True


def test_map_layer_status_follows_what_counts_as_operating(tmp_path):
    shops = [shop("a", 100, 0, status="unknown"), shop("b", 200, 0, status="trading"), shop("c", 300, 0, status="closed")]
    w, s = metres(-10, -10)
    e, n = metres(1000, 10)
    with_ledger = {f["properties"]["no"]: f["properties"]["status"] for f in build(tmp_path, shops).in_bbox([w, s, e, n])["features"]}
    assert with_ledger == {"a": "unknown", "b": "trading", "c": "closed"}
    without = {f["properties"]["no"]: f["properties"]["status"] for f in build(tmp_path, shops, ledger=False).in_bbox([w, s, e, n])["features"]}
    assert without == {"a": "trading", "b": "trading", "c": "closed"}



DATA = _targets.REPO / "data" / "tasmac_shops.json"
TN_BBOX = (8.0, 13.7, 76.1, 80.5)                    # south, north, west, east


@pytest.fixture(scope="module")
def real():
    if not DATA.exists():
        pytest.skip("data/tasmac_shops.json is not built (python tools/build_tasmac.py)")
    return json.loads(DATA.read_text(encoding="utf-8"))


def test_data_file_shape(real):
    shops = real["shops"]
    assert real["meta"]["shops"] == len(shops) > 4000
    keys = {"no", "district", "taluk", "address", "lat", "lon", "status", "mall", "src", "why", "conf"}
    assert all(keys <= set(s) for s in shops)
    assert {s["status"] for s in shops} <= {"trading", "not_trading", "closed", "unknown"}
    assert {s["conf"] for s in shops} <= {"ok", "check", "none"}
    assert len({s["no"] for s in shops}) == len(shops)                      # one record per shop number
    assert {"Pudukkottai", "Chennai", "Coimbatore"} <= {s["district"] for s in shops}


def test_every_position_is_inside_tamil_nadu_and_graded(real):
    south, north, west, east = TN_BBOX
    located = [s for s in real["shops"] if s["lat"] is not None]
    assert real["meta"]["with_location"] == len(located)
    assert all(south <= s["lat"] <= north and west <= s["lon"] <= east for s in located)
    assert all((s["lat"] is None) == (s["conf"] == "none") for s in real["shops"])   # no position <=> graded none


def test_most_shops_are_confident(real):
    located = [s for s in real["shops"] if s["lat"] is not None]
    assert sum(s["conf"] == "ok" for s in located) / len(located) > 0.95


@pytest.fixture(scope="module")
def app():
    return _targets.load("map_app")


@pytest.mark.usefixtures("real")
def test_parcel_info_carries_the_tasmac_check(app):
    plot = app.find("639259", "369")
    if not plot:
        pytest.skip("the demo plot (Vilathuppatti survey 369) is not in the loaded parcels")
    t = plot["tasmac"]
    assert t["status"] in ("ok", "none_near")
    assert t["look_m"] == 50000 and t["round_m"] == 10 and "tasmac.tn.gov.in" in t["source"]
    if t["status"] == "ok":
        n = t["nearest"]
        assert n["status"] == "trading" and n["distance_m"] % 10 == 0 and n["direction"]
        assert [s["distance_m"] for s in t["nearby"]] == sorted(s["distance_m"] for s in t["nearby"])


@pytest.mark.usefixtures("real")
def test_map_server_serves_the_tasmac_layer(app):
    srv = ThreadingHTTPServer(("127.0.0.1", 0), app.H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    try:
        with urllib.request.urlopen(f"{base}/api/tasmac?bbox=78.5,10.3,78.9,10.7", timeout=10) as r:
            fc = json.load(r)
        assert fc["type"] == "FeatureCollection" and fc["features"] and fc["truncated"] is False
        for bad in ("", "?bbox=a,b,c,d", "?bbox=1,2,3"):
            with pytest.raises(urllib.error.HTTPError) as e:
                urllib.request.urlopen(f"{base}/api/tasmac{bad}", timeout=10)
            assert e.value.code == 400
    finally:
        srv.shutdown()
