"""tools/build_osm_from_pbf.py: which OpenStreetMap ways and areas go into data/osm_zones.geojson.
Runs the real reader on a tiny .osm file written to a temporary folder."""
import sys

import _targets
import pytest

pytest.importorskip("osmium")
sys.path.insert(0, str(_targets.REPO / "tools"))
import build_osm_from_pbf as pbf  # noqa: E402


def square(first_node, x, y, d=0.002):
    """Four nodes of a closed square way, ids from first_node."""
    pts = [(x, y), (x + d, y), (x + d, y + d), (x, y + d)]
    return [(first_node + i, lon, lat) for i, (lon, lat) in enumerate(pts)]


WAYS = [  # (way id, node ids, tags)
    (1, [1, 2], {"railway": "rail", "usage": "main", "name": "Chennai - Arakkonam"}),
    (2, [1, 2], {"railway": "rail", "service": "siding"}),
    (3, [1, 2], {"railway": "subway", "tunnel": "yes"}),
    (4, [1, 2], {"railway": "construction", "construction": "subway"}),
    (5, [1, 2], {"railway": "platform"}),
    (6, [1, 2], {"railway": "abandoned"}),
    (10, [10, 11, 12, 13, 10], {"landuse": "quarry", "name": "Quarry A"}),
    (20, [20, 21, 22, 23, 20], {"aeroway": "aerodrome", "military": "airfield", "landuse": "military",
                                "name": "Tambaram Air Force Station"}),
    (30, [30, 31, 32, 33, 30], {"aeroway": "aerodrome", "iata": "MAA", "name": "Chennai International Airport"}),
    (40, [40, 41, 42, 43, 40], {"landuse": "railway"}),
]


def osm_file(tmp_path):
    nodes = [(1, 80.20, 13.05), (2, 80.21, 13.05)]
    for first, x in ((10, 80.30), (20, 80.12), (30, 80.16), (40, 80.25)):
        nodes += square(first, x, 13.0)
    xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<osm version="0.6">']
    xml += [f'<node id="{i}" version="1" lat="{lat}" lon="{lon}"/>' for i, lon, lat in nodes]
    for wid, refs, tags in WAYS:
        xml.append(f'<way id="{wid}" version="1">' + "".join(f'<nd ref="{r}"/>' for r in refs)
                   + "".join(f'<tag k="{k}" v="{v}"/>' for k, v in tags.items()) + "</way>")
    xml.append("</osm>")
    path = tmp_path / "test.osm"
    path.write_text("\n".join(xml), encoding="utf-8")
    return str(path)


@pytest.fixture(scope="module")
def zones(tmp_path_factory):
    h = pbf.Collector([pbf.TN_BOX])
    h.apply_file(osm_file(tmp_path_factory.mktemp("osm")), locations=True)
    return {(ft["properties"]["osm"], ft["properties"]["kind"]): ft["properties"]["label"] for ft in h.out["zones"]}, h


def test_tracks_are_kept_with_a_plain_label(zones):
    z, _ = zones
    assert z[("way/1", "rail")] == "railway line"
    assert z[("way/2", "rail")] == "siding / yard track"
    assert z[("way/3", "rail")] == "metro line (in tunnel)"
    assert z[("way/4", "rail")] == "metro line under construction"


def test_platforms_and_abandoned_lines_are_left_out(zones):
    z, _ = zones
    assert not any(osm in ("way/5", "way/6") for osm, _kind in z)


def test_areas_get_their_zone_kinds(zones):
    z, _ = zones
    assert z[("way/10", "quarry")] == "quarry"
    assert z[("way/20", "aerodrome")] == "military airfield"
    assert z[("way/20", "military")] == "defence land"
    assert z[("way/30", "aerodrome")] == "airport"
    assert z[("way/40", "railway_land")] == "railway land"


def test_nearby_rail_lines_stay_main_and_branch_only(zones):
    _, h = zones
    rail = sorted(ft["properties"]["osm"] for ft in h.out["amenities"] if ft["properties"]["cat"] in ("rail_line", "metro_line"))
    assert rail == ["way/1", "way/3"]
