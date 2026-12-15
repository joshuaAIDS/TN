"""Soil type check (environment/SoilType.py) and its builder (tools/build_soil.py), on a small synthetic grid."""
import io
import sys

import _targets
import numpy as np
import pytest
from environment import SoilType
from environment.SoilType import texture_class
from PIL import Image

sys.path.insert(0, str(_targets.REPO / "tools"))
import build_soil  # noqa: E402

WRB = build_soil.WRB
VERT, LUV, ARENO = WRB.index("Vertisols"), WRB.index("Luvisols"), WRB.index("Arenosols")
TF = (80.0, 13.0, 0.0025, 0.0025)            # top-left corner and cell size (~250 m)


def grid(tmp_path, wrb, clay, sand):
    d = tmp_path / "soil"
    d.mkdir(exist_ok=True)
    np.savez_compressed(d / "soil_tn.npz", wrb=np.array(wrb, np.int8), clay=np.array(clay, np.uint16),
                        sand=np.array(sand, np.uint16), silt=np.zeros_like(np.array(clay, np.uint16)),
                        transform=np.array(TF), wrb_names=np.array(WRB), source=np.array("SoilGrids test"))
    return SoilType(str(tmp_path))


def at(r, c):
    """lat, lon of the centre of cell (r, c)"""
    return TF[1] - (r + 0.5) * TF[3], TF[0] + (c + 0.5) * TF[2]


def test_missing_file_is_not_loaded(tmp_path):
    s = SoilType(str(tmp_path))
    assert s.check(12.9, 80.1)["status"] == "not_loaded"
    assert "build_soil" in s.stats()


def test_black_cotton_soil_is_high_risk_with_texture(tmp_path):
    s = grid(tmp_path, [[VERT]], [[450]], [[250]])
    r = s.check(*at(0, 0))
    assert r["status"] == "ok"
    assert (r["group"], r["common"], r["risk"], r["texture"]) == ("Vertisols", "Black cotton soil", "high", "Clay")
    assert (r["clay_pct"], r["sand_pct"], r["silt_pct"]) == (45.0, 25.0, 30.0)
    assert r["distance_m"] == 0 and r["depth"] == "30–60 cm" and r["source"] == "SoilGrids test"
    assert all(type(r[k]) is float for k in ("clay_pct", "sand_pct", "silt_pct"))


def test_red_soil_is_low_risk_unless_the_subsoil_is_very_clayey(tmp_path):
    s = grid(tmp_path, [[LUV, LUV]], [[200, 420]], [[600, 300]])
    assert s.check(*at(0, 0))["risk"] == "low"
    clayey = s.check(*at(0, 1))
    assert clayey["risk"] == "medium" and "42% clay" in clayey["note"]


def test_built_up_cell_uses_the_nearest_estimate_and_says_how_far(tmp_path):
    w = np.full((5, 5), -1)
    w[0, 4] = ARENO
    s = grid(tmp_path, w, np.full((5, 5), 80), np.full((5, 5), 880))
    r = s.check(*at(0, 2))
    assert r["group"] == "Arenosols" and r["texture"] == "Loamy sand"
    assert 500 <= r["distance_m"] <= 560          # two cells east, ~2 x 271 m at 13°N


def test_no_estimate_nearby_or_outside_the_grid(tmp_path):
    s = grid(tmp_path, np.full((20, 20), -1), np.zeros((20, 20)), np.zeros((20, 20)))
    assert s.check(*at(10, 10))["status"] == "no_data"
    assert s.check(5.0, 70.0)["status"] == "no_data"


@pytest.mark.parametrize("clay,sand,silt,want", [
    (5, 90, 5, "Sand"), (8, 80, 12, "Loamy sand"), (10, 65, 25, "Sandy loam"), (20, 40, 40, "Loam"),
    (15, 20, 65, "Silt loam"), (5, 5, 90, "Silt"), (25, 60, 15, "Sandy clay loam"), (33, 33, 34, "Clay loam"),
    (33, 10, 57, "Silty clay loam"), (40, 50, 10, "Sandy clay"), (45, 5, 50, "Silty clay"), (60, 20, 20, "Clay"),
])
def test_usda_texture_triangle(clay, sand, silt, want):
    assert texture_class(clay, sand, silt) == want


def _tiff(a, x0, y0, d):
    im = Image.fromarray(np.array(a, np.int32))
    buf = io.BytesIO()
    im.save(buf, format="TIFF", tiffinfo={33550: (d, d, 0.0), 33922: (0.0, 0.0, 0.0, x0, y0, 0.0)})
    return buf.getvalue()


def test_builder_aligns_layers_and_marks_cells_without_texture(monkeypatch):
    clay = [[300, 0], [250, 400]]
    bodies = {"MostProbable": _tiff([[29, 29, 0, 0], [29, 29, 0, 0], [11, 11, 0, 0], [11, 11, 0, 0]], 76.0, 13.7, 0.5),
              "clay_30-60cm_mean": _tiff(clay, 76.0, 13.7, 1.0),
              "sand_30-60cm_mean": _tiff([[300, 0], [300, 200]], 76.0, 13.7, 1.0),
              "silt_30-60cm_mean": _tiff([[400, 0], [450, 400]], 76.0, 13.7, 1.0)}

    class Resp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    def fake_open(url, timeout, context):
        return Resp(bodies[url.split("COVERAGEID=")[1].split("&")[0]])

    monkeypatch.setattr(build_soil.urllib.request, "urlopen", fake_open)
    d = build_soil.build()
    assert d["clay"].shape == (2, 2) and tuple(d["transform"]) == (76.0, 13.7, 1.0, 1.0)
    # the 0.5° WRB grid is sampled at each 1° cell centre; the empty cell (no clay/sand) becomes -1, never Acrisols
    assert d["wrb"].tolist() == [[29, -1], [11, 0]]
    assert str(d["wrb_names"][29]) == "Vertisols"


def test_builder_rejects_an_error_page(monkeypatch):
    class Resp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    monkeypatch.setattr(build_soil.urllib.request, "urlopen", lambda *a, **k: Resp(b"<ServiceExceptionReport/>"))
    monkeypatch.setattr(build_soil.time, "sleep", lambda s: None)
    with pytest.raises(ValueError, match="not a GeoTIFF"):
        build_soil.fetch("clay")


def test_a_point_just_outside_the_grid_is_not_the_edge_cell(tmp_path):
    s = grid(tmp_path, [[VERT, VERT], [VERT, VERT]], [[450] * 2] * 2, [[250] * 2] * 2)
    assert s.check(TF[1] + 0.001, TF[0] + 0.001)["status"] == "no_data"      # just north of the top row
    assert s.check(TF[1] - 0.001, TF[0] - 0.001)["status"] == "no_data"      # just west of the first column
