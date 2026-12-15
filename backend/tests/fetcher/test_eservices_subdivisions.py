"""Sub-division list from eservices (direct AJAX), its cache and its route. Fixtures are replies
captured live from eservices.tn.gov.in in Nov 2026 (Pudukkottai 22 / Illupur 14 / Vilathupatti 036)."""
import asyncio
import urllib.parse

import _targets
import pytest
from fastapi import HTTPException

from core.errors import FetchError
from core.ttl_cache import TTLCache
from routes import view_patta_routes
from services import eservices_ajax, subdivisions_service

FIX = _targets.TESTS / "fixtures" / "eservices"


def fixture(name):
    return (FIX / name).read_text(encoding="utf-8")


def test_parse_subdivisions_live_reply():
    known, codes = eservices_ajax.parse_subdivisions(fixture("getSubdivNo_22_14Y_036_369.xml"))
    assert known is True
    assert codes == ["1", "2A", "2B", "3", "4", "5", "6A", "6B"]


def test_parse_subdivisions_unknown_survey():
    assert eservices_ajax.parse_subdivisions("<root><flag>false</flag></root>") == (False, [])


def test_parse_subdivisions_rejects_non_xml():
    with pytest.raises(FetchError) as e:
        eservices_ajax.parse_subdivisions("<html>You are restricted")
    assert e.value.status_code == 502


def test_taluk_value_keeps_the_natham_flag():
    assert eservices_ajax._taluk_value(fixture("ruralservice_tlk_22.json"), "14") == "14/Y"
    with pytest.raises(FetchError) as e:
        eservices_ajax._taluk_value(fixture("ruralservice_tlk_22.json"), "99")
    assert e.value.status_code == 404


class FakePortal:
    """Answers eservices_ajax._get from the fixtures and records each request."""

    def __init__(self):
        self.calls = []

    def __call__(self, opener, url, referer=None, ajax=False, timeout=30, data=None):
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(url).query))
        self.calls.append((q, data))
        if q.get("ser") == "dist":
            return '[{"dcode":"22","dname":"Pudukkottai"}]', "text/xml"
        if q.get("ser") == "tlk":
            return fixture("ruralservice_tlk_22.json"), "text/xml"
        if q.get("ser") == "vill":
            return fixture("ruralservice_vill_22_14.json"), "text/xml"
        return fixture("getSubdivNo_22_14Y_036_369.xml"), "text/xml;charset=ISO-8859-1"


def test_list_subdivisions_replays_the_page(monkeypatch):
    portal = FakePortal()
    monkeypatch.setattr(eservices_ajax, "_get", portal)
    known, codes = eservices_ajax.list_subdivisions("22", "14", "36", "369", session=(object(), "form"))
    assert known and codes[:3] == ["1", "2A", "2B"]
    steps = [q.get("ser") or q["page"] for q, _ in portal.calls]
    assert steps == ["dist", "tlk", "vill", "getSubdivNo"]
    assert all(data == b"" for _, data in portal.calls)           # POSTs with an empty body, as the page
    assert portal.calls[-1][0] == {"page": "getSubdivNo", "districtCode": "22", "talukCode": "14/Y",
                                   "villageCode": "036", "surveyno": "369", "landtype": "R", "flag": "F"}


def test_list_subdivisions_unknown_village(monkeypatch):
    monkeypatch.setattr(eservices_ajax, "_get", FakePortal())
    with pytest.raises(FetchError) as e:
        eservices_ajax.list_subdivisions("22", "14", "999", "369", session=(object(), "form"))
    assert e.value.status_code == 404


def test_ttl_cache_expires_and_stays_bounded():
    now = [0.0]
    c = TTLCache(2, 10, clock=lambda: now[0])
    c.put("a", 1)
    c.put("b", 2)
    c.put("c", 3)
    assert c.get("a") is None and c.get("c") == 3 and len(c) == 2
    now[0] = 11
    assert c.get("b") is None and c.get("c") is None


@pytest.fixture
def service(monkeypatch):
    calls = []

    def fake(district, taluk, village, survey):
        calls.append((district, taluk, village, survey))
        return True, ["1A1", "1A2", "1B"]

    monkeypatch.setattr(subdivisions_service, "_cache", TTLCache(8, 60))
    monkeypatch.setattr(subdivisions_service, "_state", {"blocked_until": 0.0})
    monkeypatch.setattr(eservices_ajax, "list_subdivisions", fake)
    return calls


def test_lookup_asks_for_the_base_survey_once(service):
    r = subdivisions_service.lookup("22", "14", "036", "148/1a2")
    assert r["survey_no"] == "148" and r["known"] is True and r["subdivisions"] == ["1A1", "1A2", "1B"]
    assert r["source"].startswith("eservices.tn.gov.in") and r["fetched_at"]
    assert subdivisions_service.lookup("22", "14", "036", "148") is r
    assert service == [("22", "14", "036", "148")]


def test_lookup_validates_input(service):
    for args in (("22", "x", "036", "148"), ("22", "14", "036", ""), ("22", "14", "036", "1234567")):
        with pytest.raises(FetchError) as e:
            subdivisions_service.lookup(*args)
        assert e.value.status_code == 400
    assert service == []


def test_rate_limit_becomes_429_and_pauses_the_portal(monkeypatch, service):
    hits = []

    def limited(*a):
        hits.append(a)
        raise FetchError(eservices_ajax.RATE_LIMIT_MSG, 503)

    monkeypatch.setattr(eservices_ajax, "list_subdivisions", limited)
    for _ in range(2):
        with pytest.raises(FetchError) as e:
            subdivisions_service.lookup("22", "14", "036", "148", clock=lambda: 100.0)
        assert e.value.status_code == 429
    assert len(hits) == 1                                          # second call never reached the portal


def test_route_maps_errors(monkeypatch):
    def boom(*a):
        raise FetchError("limited", 429)

    monkeypatch.setattr(subdivisions_service, "lookup", boom)
    with pytest.raises(HTTPException) as e:
        asyncio.run(view_patta_routes.subdivisions("22", "14", "036", "148"))
    assert e.value.status_code == 429
    monkeypatch.setattr(subdivisions_service, "lookup", lambda *a: {"known": False, "subdivisions": []})
    assert asyncio.run(view_patta_routes.subdivisions("22", "14", "036", "148")) == {"known": False, "subdivisions": []}
