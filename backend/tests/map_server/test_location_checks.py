"""Location checks from downloadable data: railway, aerodrome, quarry and defence land (OpenStreetMap zones) and the
Chennai flood hazard zones. Each test builds a small data file in a temporary folder, so none depends on a real build.
"""
import io
import json
import sys
import urllib.error

import _targets
import pytest
from environment import FloodHazard, MappedZones, _m_per_deg_geodetic
from shapely.geometry import LineString, box, mapping

sys.path.insert(0, str(_targets.REPO / "tools"))
import build_flood_hazard as bfh  # noqa: E402

LAT0, LON0 = 13.05, 80.22   # Chennai


def pt(east, north):
    """(lon, lat) of the point this many metres east and north of (LON0, LAT0)."""
    ky, kx = _m_per_deg_geodetic(LAT0)
    return LON0 + east / kx, LAT0 + north / ky


def rect(w, s, e, n):
    """A box given in metres east / north of the origin."""
    return box(*pt(w, s), *pt(e, n))


PLOT = rect(-50, -50, 50, 50)          # 100 m x 100 m


def feature(geom, **props):
    return {"type": "Feature", "geometry": mapping(geom), "properties": props}


def zones(tmp_path, *feats):
    fc = {"type": "FeatureCollection", "source": "OSM test extract", "date": "2026-11-01", "features": list(feats)}
    (tmp_path / "osm_zones.geojson").write_text(json.dumps(fc), encoding="utf-8")
    return MappedZones(str(tmp_path))


def north_south_line(east, kind="rail", label="railway line"):
    return feature(LineString([pt(east, -2000), pt(east, 2000)]), kind=kind, label=label, name="Beach - Tambaram",
                   osm="way/1")



def test_railway_within_30_m_is_near_and_carries_source_and_date(tmp_path):
    r = zones(tmp_path, north_south_line(70)).check(PLOT, "railway")
    assert r["status"] == "near"
    assert r["near"][0]["distance_m"] == 20
    assert r["near"][0]["kind"] == "railway line" and r["near"][0]["name"] == "Beach - Tambaram"
    assert (r["near_m"], r["source"], r["dataset_date"], r["approximate"]) == (30, "OSM test extract", "2026-11-01", True)


def test_railway_beyond_30_m_is_clear_with_the_nearest_distance(tmp_path):
    r = zones(tmp_path, north_south_line(150)).check(PLOT, "railway")
    assert r["status"] == "clear" and r["near"] == []
    assert r["nearest"]["distance_m"] == 100


def test_railway_crossing_the_plot_is_inside_with_its_length(tmp_path):
    r = zones(tmp_path, north_south_line(0)).check(PLOT, "railway")
    assert r["status"] == "inside"
    assert r["inside"][0]["length_m"] == 100


def test_plot_on_mapped_railway_land_is_inside(tmp_path):
    land = feature(rect(-200, -200, 200, 0), kind="railway_land", label="railway land", name="", osm="way/2")
    r = zones(tmp_path, land).check(PLOT, "railway")
    assert r["status"] == "inside"
    assert r["inside"][0]["kind"] == "railway land" and r["inside"][0]["pct"] == pytest.approx(50, abs=0.5)


def test_nothing_within_the_search_radius_is_clear_without_nearest(tmp_path):
    r = zones(tmp_path, north_south_line(5000)).check(PLOT, "railway")
    assert r["status"] == "clear" and r["nearest"] is None


def test_other_kinds_do_not_count_for_the_railway(tmp_path):
    quarry = feature(rect(-100, -100, 100, 100), kind="quarry", label="quarry", name="", osm="way/3")
    assert zones(tmp_path, quarry).check(PLOT, "railway")["status"] == "clear"



def test_aerodrome_within_20_km_needs_a_height_check(tmp_path):
    ad = feature(rect(15000, -1000, 17000, 1000), kind="aerodrome", label="airport", name="Chennai Airport", osm="way/4")
    r = zones(tmp_path, ad).check(PLOT, "aerodrome")
    assert r["status"] == "near"
    assert r["near"][0]["distance_m"] == pytest.approx(14950, abs=5)
    assert r["near_m"] == 20000


def test_aerodrome_beyond_20_km_is_clear(tmp_path):
    ad = feature(rect(25000, -1000, 27000, 1000), kind="aerodrome", label="airport", name="", osm="way/4")
    r = zones(tmp_path, ad).check(PLOT, "aerodrome")
    assert r["status"] == "clear" and r["nearest"]["distance_m"] == pytest.approx(24950, abs=5)


def test_quarry_overlap_reports_area_and_share(tmp_path):
    q = feature(rect(0, -50, 300, 50), kind="quarry", label="quarry", name="Blue metal quarry", osm="way/5")
    r = zones(tmp_path, q).check(PLOT, "quarry")
    assert r["status"] == "inside"
    assert r["inside"][0]["overlap_m2"] == pytest.approx(5000, rel=0.01)
    assert r["inside"][0]["pct"] == pytest.approx(50, abs=0.5)


def test_a_sliver_overlap_is_a_boundary_mismatch_not_inside(tmp_path):
    q = feature(rect(49, -50, 300, 50), kind="quarry", label="quarry", name="", osm="way/5")
    r = zones(tmp_path, q).check(PLOT, "quarry")
    assert r["status"] == "near" and r["near"][0]["distance_m"] == 0


def test_defence_land_within_100_m_is_near(tmp_path):
    d = feature(rect(130, -50, 500, 50), kind="military", label="defence land", name="Cantonment", osm="way/6")
    r = zones(tmp_path, d).check(PLOT, "defence")
    assert r["status"] == "near" and r["near"][0]["distance_m"] == 80


def test_zones_not_loaded_without_the_file(tmp_path):
    z = MappedZones(str(tmp_path))
    assert {z.check(PLOT, name)["status"] for name in MappedZones.CHECKS} == {"not_loaded"}



def flood(tmp_path, *feats):
    (tmp_path / "flood").mkdir()
    fc = {"type": "FeatureCollection", "source": "Flood test map", "licence": "Public domain", "url": "https://x",
          "dataset_date": "2025-11-25", "fetched_at": "2026-11-27", "features": list(feats)}
    (tmp_path / "flood" / "chennai_flood_hazard.geojson").write_text(json.dumps(fc), encoding="utf-8")
    return FloodHazard(str(tmp_path))


def test_flood_status_is_the_worst_zone_the_plot_overlaps(tmp_path):
    f = flood(tmp_path, feature(rect(-500, -500, 0, 500), zone="high"), feature(rect(0, -500, 500, 500), zone="low"))
    r = f.check(PLOT)
    assert r["status"] == r["zone"] == "high"
    assert [(z["zone"], round(z["pct"])) for z in r["zones"]] == [("high", 50), ("low", 50)]
    assert r["mapped_pct"] == pytest.approx(100, abs=0.2)
    assert (r["source"], r["dataset_date"], r["licence"]) == ("Flood test map", "2025-11-25", "Public domain")


def test_plot_outside_the_mapped_area_is_not_mapped_never_clear(tmp_path):
    r = flood(tmp_path, feature(rect(1000, 1000, 2000, 2000), zone="low")).check(PLOT)
    assert r["status"] == "not_mapped" and r["zone"] is None and r["mapped_pct"] == 0


def test_plot_partly_inside_the_mapped_area_reports_the_mapped_share(tmp_path):
    r = flood(tmp_path, feature(rect(-500, -500, 0, 500), zone="moderate")).check(PLOT)
    assert r["status"] == "moderate"
    assert r["mapped_pct"] == pytest.approx(50, abs=0.5)


def test_flood_not_loaded_without_the_file(tmp_path):
    assert FloodHazard(str(tmp_path)).check(PLOT)["status"] == "not_loaded"



KML = """<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Chennai Flood Hazard Zones</name>
 <description>High, moderate and low hazard</description>
 <Folder><name>High Hazard</name>
  <Placemark><name>Zone 1</name><Polygon><outerBoundaryIs><LinearRing><coordinates>
   80.200,13.000,0 80.225,13.000,0 80.225,13.010,0 80.200,13.010,0 80.200,13.000,0
  </coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
 </Folder>
 <Placemark><name>Zone 2</name><ExtendedData><Data name="Hazard"><value>Moderate</value></Data></ExtendedData>
  <MultiGeometry><Polygon><outerBoundaryIs><LinearRing><coordinates>
   80.300,13.000 80.305,13.000 80.305,13.005 80.300,13.005 80.300,13.000
  </coordinates></LinearRing></outerBoundaryIs></Polygon></MultiGeometry></Placemark>
 <Placemark><name>Zone 3</name><styleUrl>#low_risk</styleUrl><Polygon><outerBoundaryIs><LinearRing><coordinates>
   80.400,13.000 80.405,13.000 80.405,13.005 80.400,13.005 80.400,13.000
  </coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
 <Placemark><name>Label only</name><Point><coordinates>80.1,13.1</coordinates></Point></Placemark>
</Document></kml>"""


@pytest.mark.parametrize("texts,zone", [
    (["Zone 1", "", "High Hazard"], "high"),
    (["#moderate_risk"], "moderate"),
    (["Very Low"], "low"),
    (["High, moderate and low", "Low"], "low"),     # a legend naming every zone is skipped
    (["Highway 4"], None),
])
def test_classify_reads_the_zone_word(texts, zone):
    assert bfh.classify(texts) == zone


def test_build_reads_folders_fields_and_styles_and_cuts_a_grid(tmp_path):
    src = tmp_path / "hazard.kml"
    src.write_text(KML, encoding="utf-8")
    (tmp_path / "flood").mkdir()
    out = tmp_path / "flood" / "chennai_flood_hazard.geojson"
    meta, n = bfh.build(str(src), str(out), "2025-11-25")
    assert meta["polygons"] == {"high": 1, "moderate": 1, "low": 1}
    assert meta["skipped_placemarks"] == 1
    assert n == 5                                  # the 2.5 km high zone spans three 0.01 degree cells
    f = FloodHazard(str(tmp_path))
    inside_high = box(80.21, 13.002, 80.212, 13.004)
    assert f.check(inside_high)["status"] == "high"
    assert f.check(box(80.301, 13.001, 80.302, 13.002))["status"] == "moderate"
    assert f.check(box(80.5, 13.5, 80.501, 13.501))["status"] == "not_mapped"


def test_build_rejects_a_file_without_zones(tmp_path):
    src = tmp_path / "other.kml"
    src.write_text('<kml xmlns="http://www.opengis.net/kml/2.2"><Document/></kml>', encoding="utf-8")
    with pytest.raises(SystemExit, match="No polygon"):
        bfh.build(str(src), str(tmp_path / "out.geojson"), "2025-11-25")


def test_a_refused_download_exits_2_and_keeps_no_file(tmp_path, monkeypatch, capsys):
    def refuse(*a, **k):
        raise urllib.error.HTTPError(bfh.URL, 403, "Forbidden", {}, io.BytesIO(b""))
    monkeypatch.setattr(bfh.urllib.request, "urlopen", refuse)
    dest = tmp_path / "hazard.kml"
    with pytest.raises(SystemExit) as e:
        bfh.download(str(dest))
    assert e.value.code == bfh.BLOCKED
    assert not dest.exists() and not (tmp_path / "hazard.kml.part").exists()
    assert "--from" in capsys.readouterr().out
