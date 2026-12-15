"""Plot shape, size and facing from the map outline (plot_shape.py)."""
import math

import _targets  # noqa: F401
import plot_shape as ps
import pytest
import shapely
from environment import _m_per_deg_geodetic
from shapely.geometry import Polygon, box

LAT, LON = 13.0, 80.0
KY, KX = _m_per_deg_geodetic(LAT)


def rect(e0, n0, e1, n1):
    """box from metres east / north of (LON, LAT)"""
    return box(LON + e0 / KX, LAT + n0 / KY, LON + e1 / KX, LAT + n1 / KY)


def faces(r):
    return {s["faces"]: s for s in r["sides"]}


def test_rectangle_with_one_open_side_has_a_likely_front():
    plot = rect(0, 0, 15, 30)
    around = [rect(-15, 0, 0, 30), rect(15, 0, 30, 30), rect(0, -20, 15, 0)]      # west, east, south
    r = ps.shape_of(plot, around)
    assert r["status"] == "ok" and r["label"] == "Rectangle"
    assert (r["length_m"], r["width_m"], r["aspect"], r["corners"], r["tilt_deg"]) == (30.0, 15.0, 2.0, 4, 0.0)
    f = faces(r)
    assert set(f) == {"N", "E", "S", "W"}
    assert f["N"]["open_m"] >= 12 and f["E"]["open_m"] == f["S"]["open_m"] == f["W"]["open_m"] == 0
    assert r["open_sides"] == ["N"] and r["likely_front"] == "N"
    assert [s["faces"] for s in r["sides"]] == ["N", "E", "S", "W"]              # clockwise from north


def test_no_neighbours_means_every_side_is_open_and_no_guess():
    r = ps.shape_of(rect(0, 0, 20, 20))
    assert r["label"] == "Square" and len(r["open_sides"]) == 4 and r["likely_front"] is None


def test_surrounded_plot_has_no_open_side():
    plot = rect(0, 0, 20, 20)
    around = [rect(-20, 0, 0, 20), rect(20, 0, 40, 20), rect(0, -20, 20, 0), rect(0, 20, 20, 40)]
    r = ps.shape_of(plot, around)
    assert r["open_sides"] == [] and r["likely_front"] is None


def test_a_tiny_gap_is_not_a_road():
    plot = rect(0, 0, 20, 20)
    around = [rect(-20, 0, 0, 20), rect(20, 0, 40, 20), rect(0, -20, 20, 0), rect(0, 20.5, 20, 40)]   # 0.5 m gap
    assert ps.shape_of(plot, around)["open_sides"] == []


def test_far_away_surveys_are_ignored():
    plot = rect(0, 0, 20, 20)
    assert len(ps.shape_of(plot, [rect(100, 100, 120, 120)])["open_sides"]) == 4


def test_tilted_plot_faces_the_intercardinal_directions():
    sq = shapely.affinity.rotate(rect(0, 0, 20, 20), 45, origin="centroid")
    r = ps.shape_of(sq)
    assert r["tilt_deg"] == pytest.approx(45, abs=1)
    assert sorted(s["faces"] for s in r["sides"]) == ["NE", "NW", "SE", "SW"]


@pytest.mark.parametrize("bearing,want", [(0, "N"), (22.4, "N"), (22.6, "NE"), (90, "E"), (200, "S"), (337.6, "N"), (-10, "N")])
def test_compass8(bearing, want):
    assert ps.compass8(bearing) == want


def test_shape_labels():
    tri = Polygon([(LON, LAT), (LON + 20 / KX, LAT), (LON, LAT + 20 / KY)])
    assert ps.shape_of(tri)["label"] == "Triangular"
    ell = shapely.union_all([rect(0, 0, 30, 10), rect(0, 0, 10, 30)])      # L-shape: covers 5/9 of its rectangle
    r = ps.shape_of(ell)
    assert r["label"] == "Irregular" and r["corners"] == 6
    small = rect(0, 0, 30, 20).difference(rect(27, 17, 30, 20))           # 98.5%: a drawing wobble
    assert ps.shape_of(small)["label"] == "Rectangle"
    notch = rect(0, 0, 20, 20).difference(rect(15, 15, 20, 20))           # 94%: a corner cut worth naming
    assert ps.shape_of(notch)["label"] == "Nearly rectangular"
    cut = rect(0, 0, 20, 20).difference(rect(12, 12, 20, 20))             # 84%
    assert ps.shape_of(cut)["label"] == "Nearly rectangular"


def test_multipolygon_uses_its_largest_part():
    g = shapely.union_all([rect(0, 0, 30, 15), rect(100, 100, 102, 102)])
    r = ps.shape_of(g)
    assert (r["length_m"], r["width_m"]) == (30.0, 15.0)


def test_degenerate_outline():
    line_like = Polygon([(LON, LAT), (LON + 1e-4, LAT), (LON + 2e-4, LAT)])
    assert ps.shape_of(line_like)["status"] == "no_shape"
    assert math.isfinite(ps.shape_of(rect(0, 0, 1, 1))["aspect"])
