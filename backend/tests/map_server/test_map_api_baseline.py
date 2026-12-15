import json
import socket
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import _targets
import pytest


def _free_port() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


LAYERS = _targets.TESTS / "fixtures" / "layers"     # OSM layers and wells clipped to the demo plots (make_layers.py)


def fixture_layers() -> dict:
    """The location-check layers built from small fixture files, so a data rebuild does not move the baseline."""
    from environment import (BurialGrounds, FloodHazard, Groundwater, MappedZones, Nearby, PowerLines, SoilType,
                             TasmacShops, WaterBodies)
    d = str(LAYERS)
    return {"WATER": WaterBodies(d), "GW": Groundwater(d), "BURIAL": BurialGrounds(d), "POWER": PowerLines(d),
            "NEARBY": Nearby(d), "ZONES": MappedZones(d), "FLOOD": FloodHazard(d), "TASMAC": TasmacShops(d),
            "SOIL": SoilType(d)}


@pytest.fixture(scope="module")
def stack():
    with pytest.MonkeyPatch.context() as mp:
        app = _targets.load("map_app")
        for name, layer in fixture_layers().items():
            mp.setattr(app, name, layer)
        yield from _serve_stack(app)


def _serve_stack(app):
    mock = _targets.load_mock_fetcher()
    fport = _free_port()
    fsrv = ThreadingHTTPServer(("127.0.0.1", fport), mock.H)
    threading.Thread(target=fsrv.serve_forever, daemon=True).start()
    bridge = _targets.load("bridge")
    previous = bridge.FETCHER_URL
    bridge.FETCHER_URL = f"http://127.0.0.1:{fport}"
    port = _free_port()
    srv = ThreadingHTTPServer(("127.0.0.1", port), app.H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield {"base": f"http://127.0.0.1:{port}", "fetcher": f"http://127.0.0.1:{fport}"}
    srv.shutdown()
    fsrv.shutdown()
    bridge.FETCHER_URL = previous


def get(base, path, method="GET", body=None):
    req = urllib.request.Request(base + path, method=method, data=body)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read(), r.headers
    except urllib.error.HTTPError as e:
        return e.code, e.read(), e.headers


def baseline(name):
    return json.loads((_targets.BASELINE / name).read_text(encoding="utf-8"))


@pytest.mark.parametrize(
    "path,file",
    [
        ("/api/meta", "meta.json"),
        ("/api/parcel?lng=78.74677&lat=10.50878", "parcel.json"),
        ("/api/find?village=639259&survey=369", "find.json"),
        ("/api/villages?q=vilathu", "villages.json"),
        ("/api/parcels?bbox=78.745,10.507,78.749,10.511", "parcels_bbox.json"),
        ("/api/roads", "roads.json"),
        ("/api/docs/ec/find-village?name=Vilathuppatti&district_hint=Pudukkottai", "docs_ec_find_village.json"),
        ("/api/docs/ec/hierarchy", "docs_ec_hierarchy.json"),
    ],
)
def test_endpoint_matches_baseline(stack, path, file):
    code, body, headers = get(stack["base"], path)
    assert code == 200
    assert headers["Content-Type"] == "application/json; charset=utf-8"
    assert json.loads(body) == baseline(file)


def test_docs_status_reports_reachable_fetcher(stack):
    code, body, _ = get(stack["base"], "/api/docs/status")
    got, want = json.loads(body), baseline("docs_status.json")
    assert code == 200
    assert got["reachable"] is True and want["reachable"] is True
    assert got["fetcher_url"] == stack["fetcher"]
    assert set(got) == set(want)


def test_known_parcel_shape(stack):
    _, body, _ = get(stack["base"], "/api/find?village=639259&survey=369")
    p = json.loads(body)
    assert p["survey_no"] == "369" and p["village"] == "Vilathuppatti"
    assert p["rev_codes"] == {"district": "22", "taluk": "14", "village": "036"}
    assert {"road_widening", "geometry", "neighbours", "centroid", "area_sqm", "lgd"} <= set(p)


def test_missing_parcel_returns_null(stack):
    code, body, _ = get(stack["base"], "/api/find?village=639259&survey=NOPE")
    assert code == 200 and json.loads(body) is None
    code, body, _ = get(stack["base"], "/api/parcel?lng=0&lat=0")
    assert code == 200 and json.loads(body) is None


@pytest.mark.parametrize("path,detail", [
    ("/api/parcels", "Bad request: missing parameter 'bbox'."),
    ("/api/parcels?bbox=1,2,3", "Bad request: parameter 'bbox' must be four numbers: west,south,east,north."),
    ("/api/parcels?bbox=a,b,c,d", "Bad request: parameter 'bbox' must be four numbers: west,south,east,north."),
    ("/api/villagegeo?bbox=78,10,79,nan", "Bad request: parameter 'bbox' must be four numbers: west,south,east,north."),
    ("/api/parcel?lng=78.7", "Bad request: missing parameter 'lat'."),
    ("/api/parcel?lng=x&lat=10", "Bad request: parameter 'lng' must be a number."),
    ("/api/parcel?lng=inf&lat=10", "Bad request: parameter 'lng' must be a finite number."),
])
def test_bad_request_is_400(stack, path, detail):
    code, body, _ = get(stack["base"], path)
    assert code == 400 and json.loads(body) == {"detail": detail}


def test_every_document_kind_reaches_the_bridge(stack):
    """A kind the bridge forwards must not be answered 404 by the map server itself (eCourts was)."""
    code, body, _ = get(stack["base"], "/api/docs/ecourts/start", "POST", json.dumps({"district": "Pudukkottai"}).encode())
    assert code == 200 and json.loads(body)["status"] == "captcha"
    for kind in _targets.load("bridge").PREFIX:
        code, body, _ = get(stack["base"], f"/api/docs/{kind}/no-such-endpoint")
        assert code == 404 and json.loads(body)["detail"].startswith("Unknown document endpoint"), kind


def test_serves_only_the_built_frontend(stack):
    """The API serves ../frontend/dist (when built) and nothing else: no data files, no fetcher settings."""
    import os
    built = os.path.isfile(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "..", "..", "frontend", "dist", "index.html"))
    code, body, headers = get(stack["base"], "/")
    if built:
        assert code == 200 and "text/html" in headers["Content-Type"] and b'id="root"' in body
        code, body, headers = get(stack["base"], "/some/client/route")      # client-side app: unknown paths fall back to the page
        assert code == 200 and b'id="root"' in body
    else:
        assert code == 404 and "frontend is not built" in json.loads(body)["detail"]
    for path in ("/data/names.json", "/fetcher/.env", "/server.py", "/environment.py"):
        code, body, _ = get(stack["base"], path)
        assert b"lgd" not in body and b"API_KEY" not in body and b"import " not in body, path


def test_post_too_large_and_unknown(stack):
    code, body, _ = get(stack["base"], "/api/docs/ec/start-search", "POST", b"x" * 65_000)
    assert code == 413
    code, body, _ = get(stack["base"], "/api/elsewhere", "POST", b"{}")
    assert code == 404 and json.loads(body) == {"detail": "Not found."}
