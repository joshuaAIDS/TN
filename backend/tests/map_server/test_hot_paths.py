"""Indexed lookups on the map server's per-request paths give the same answers as a brute-force scan."""
import json

import _targets
import pytest
import shapely
from environment import WaterBodies, _m_per_deg_geodetic
from shapely.geometry import GeometryCollection, LineString, MultiPolygon, Point, box, mapping

import parcel_store
from roads import RoadWidening, to_m

LAT0, LON0 = 10.5, 78.75


def pt(east, north):
    ky, kx = _m_per_deg_geodetic(LAT0)
    return LON0 + east / kx, LAT0 + north / ky


def rect(w, s, e, n):
    return box(*pt(w, s), *pt(e, n))


PLOT = rect(-50, -50, 50, 50)


def water(tmp_path, *geoms):
    fc = {"type": "FeatureCollection", "source": "test water",
          "features": [{"type": "Feature", "geometry": mapping(g), "properties": {"name": f"w{i}", "kind": "tank"}}
                       for i, g in enumerate(geoms)]}
    (tmp_path / "water_bodies.geojson").write_text(json.dumps(fc), encoding="utf-8")
    return WaterBodies(str(tmp_path))


def test_water_nearest_ignores_bodies_beyond_the_look_radius(tmp_path):
    corner_pond = rect(420, 420, 440, 440)          # inside the square query window, about 545 m away
    r = water(tmp_path, corner_pond).check(PLOT)
    assert r["status"] == "clear" and r["nearest"] is None


def test_water_nearest_and_near(tmp_path):
    r = water(tmp_path, rect(80, -10, 90, 10), rect(350, -10, 360, 10)).check(PLOT)
    assert r["status"] == "near"
    assert [n["name"] for n in r["near"]] == ["w0"] and 25 <= r["near"][0]["distance_m"] <= 35
    assert r["nearest"]["name"] == "w0"


def test_nearest_highway_uses_the_index_and_matches_a_scan(tmp_path):
    lines = [LineString([pt(e, -3000), pt(e, 3000)]) for e in (900, -400, 2500)]
    fc = {"type": "FeatureCollection", "features": [{"type": "Feature", "geometry": mapping(g), "properties": {"name": f"NH{i}"}}
                                                    for i, g in enumerate(lines)]}
    (tmp_path / "highways.geojson").write_text(json.dumps(fc), encoding="utf-8")
    rw = RoadWidening(str(tmp_path), [], [], shapely.STRtree([]))
    brute = min(((n, to_m(PLOT).distance(line)) for n, line in rw.lines_m), key=lambda x: x[1])
    assert rw.nearest(PLOT) == {"road": brute[0], "distance_m": round(brute[1])} and brute[0] == "NH1"


def test_max_districts_is_at_least_one(monkeypatch):
    monkeypatch.setenv("MAX_DISTRICTS", "0")
    assert parcel_store._max_districts() == 1
    monkeypatch.setenv("MAX_DISTRICTS", "5")
    assert parcel_store._max_districts() == 5


@pytest.fixture(scope="module")
def app():
    return _targets.load("map_app")


def test_batched_geometry_rounding_matches_the_json_round_trip(app):
    shapes = [box(78.1234567891, 10.9876543219, 78.2234567891, 11.0876543219),
              MultiPolygon([box(0.1234567, 0.1234567, 1.7654321, 1.7654321), box(3, 3, 4, 4.0000004)]),
              GeometryCollection([Point(1.00000049, 2.00000051), LineString([(0, 0), (1.1111119, 2.2222221)])])]
    want = [json.loads(json.dumps(mapping(g)), parse_float=lambda x: round(float(x), 6)) for g in shapes]
    assert app.round_geoms(shapes) == want
    assert app.round_geom(shapes[0]) == want[0]


@pytest.mark.parametrize("q", ["", "pudu", "vilathu", "639259", "illuppur", "PUDU ", "zzzz"])
def test_village_search_matches_a_full_scan(app, q):
    s = q.strip().lower()
    scan = [p for p in app.VILLAGE_PROPS if not s or s in p["name"].lower() or s == p["code"].lower()
            or s in app.VILLAGE_TALUK.get(p["code"], "").lower()]
    scan.sort(key=lambda p: (s not in p["name"].lower(), not p["name"].lower().startswith(s), p["name"]))
    assert [p["code"] for p in app.search_villages(q)] == [p["code"] for p in scan[:app.VILLAGE_RESULTS]]
