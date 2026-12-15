"""Guideline value over plain HTTP (services/guideline_http.py) and the lookup's browser fallback, offline."""
import importlib
from pathlib import Path

import _targets  # noqa: F401  (puts the fetcher on sys.path)
import pytest

from core.errors import FetchError

gh = importlib.import_module("services.guideline_http")
gs = importlib.import_module("services.guideline_service")

FIX = Path(__file__).resolve().parents[1] / "fixtures" / "tnreginet" / "guideline_survey_10.html"
HOME = """<script>var csrf = 'd2a22488-7e5a-4926-b5b1-cadc85f42d03';</script>
<select name="dr" id="districtList"><option value="-1" selected="selected">- Select -</option>
<option value="17">Ariyalur</option><option value="35">Chengalpattu</option></select>"""
SROS = "<?xml version='1.0'?><option value='-1'>- Select -</option><option value='20060'>Gooduvancheri</option>"
VILLAGES = "<option value='-1'>- Select -</option><option value='112'>Adhanoor</option><option value='113'>Ammanambakkam</option>"
ORIGIN = "https://tnreginet.gov.in"


@pytest.fixture
def portal(monkeypatch):
    """a fake tnreginet: records every request and answers from `answers`"""
    gh.LISTS.clear()
    gh.ANSWERS.clear()
    gh.SESSION.opener = None
    calls = []
    answers = {"homePage": [HOME], "getSroOptionByDistrict": [SROS], "getVillageOptionBySro": [VILLAGES],
               "criteriaSearch": [FIX.read_text(encoding="utf-8")]}

    def fake(opener, url, form=None, referer=None):
        action = url.split("actionVal=")[1].split("&")[0]
        calls.append((action, url, form))
        queue = answers[action]
        return queue.pop(0) if len(queue) > 1 else queue[0]

    monkeypatch.setattr(gh, "_request", fake)
    return calls, answers


def test_parse_the_real_answer():
    head, rows = gh.parse_result(FIX.read_text(encoding="utf-8"))
    assert head[:2] == ["Sr.No.", "Survey/Subdivision No."] and len(head) == 7
    assert len(rows) == 4
    assert rows[0] == {"survey": "10/1", "value_british": "700/ Square Feet", "value_metric": "7535/ Square Metre",
                       "classification": "Residential Class II Type - I", "effective_from": "01-Jul-2024"}


def test_parse_no_result_and_a_page_that_is_not_an_answer():
    assert gh.parse_result("<div>No records found.</div>") == ([], [])
    assert gh.parse_result("<html>Session expired</html>") is None


def test_options_skip_the_placeholder_and_unescape():
    assert gh.options(SROS) == [("20060", "Gooduvancheri")]
    assert gh.options("<option value='5'>T.Nagar &amp; Co</option>") == [("5", "T.Nagar & Co")]


def test_match_exact_contains_and_close_spelling():
    opts = [("1", "Gooduvancheri"), ("2", "Chengleput Joint I"), ("3", "Navalur")]
    assert gh.match(opts, "navalur", "SRO") == ("3", "Navalur")
    assert gh.match(opts, "Chengleput", "SRO") == ("2", "Chengleput Joint I")
    assert gh.match(opts, "Guduvancheri", "SRO") == ("1", "Gooduvancheri")
    with pytest.raises(FetchError) as e:
        gh.match(opts, "Madurai", "SRO")
    assert e.value.status_code == 400 and "Navalur" in str(e.value)


def test_search_sends_the_portal_form_and_caches(portal):
    calls, _ = portal
    r = gh.search(ORIGIN, "Chengalpattu", "Gooduvancheri", "Adhanoor", "10")
    assert r["place"] == ("Chengalpattu", "Gooduvancheri", "Adhanoor") and len(r["rows"]) == 4 and not r["cached"]
    assert [c[0] for c in calls] == ["homePage", "getSroOptionByDistrict", "getVillageOptionBySro", "criteriaSearch"]
    assert "districtId=35" in calls[1][1] and "sroId=20060" in calls[2][1]
    form = calls[3][2]
    assert form["searchCriteria"] == "2" and form["txt_SearchCriteria"] == "10" and form["cmb_reg_village"] == "112"
    assert form["_csrf"] == "d2a22488-7e5a-4926-b5b1-cadc85f42d03" and "_csrf=d2a22488" in calls[3][1]
    again = gh.search(ORIGIN, "Chengalpattu", "Gooduvancheri", "Adhanoor", "10")
    assert again["cached"] and again["rows"] == r["rows"] and len(calls) == 4      # no new request at all
    gh.search(ORIGIN, "Chengalpattu", "Gooduvancheri", "Ammanambakkam", "10")
    assert [c[0] for c in calls[4:]] == ["criteriaSearch"]                        # lists come from the cache


def test_an_expired_session_is_renewed_once(portal):
    calls, answers = portal
    answers["criteriaSearch"] = ["<html>Session expired</html>", FIX.read_text(encoding="utf-8")]
    r = gh.search(ORIGIN, "Chengalpattu", "Gooduvancheri", "Adhanoor", "10")
    assert len(r["rows"]) == 4
    assert [c[0] for c in calls].count("homePage") == 2


def test_a_portal_that_never_answers_with_a_table_fails(portal):
    _, answers = portal
    answers["criteriaSearch"] = ["<html>Session expired</html>"]
    with pytest.raises(FetchError) as e:
        gh.search(ORIGIN, "Chengalpattu", "Gooduvancheri", "Adhanoor", "10")
    assert e.value.status_code == 502


def test_survey_must_be_digits(portal):
    with pytest.raises(FetchError) as e:
        gh.search(ORIGIN, "Chengalpattu", "Gooduvancheri", "Adhanoor", "10/1")
    assert e.value.status_code == 400


def test_answers_expire_and_clear():
    from core.ttl_cache import TTLCache
    now = [1000.0]
    c = TTLCache(5, 10, clock=lambda: now[0])
    c.put("k", 1)
    assert c.get("k") == 1
    now[0] += 11
    assert c.get("k") is None
    c.put("k", 2)
    c.clear()
    assert c.get("k") is None and len(c) == 0


def test_portal_clients_share_one_user_agent():
    from core.config import BROWSER_UA
    from services import eservices_ajax, waqf_service
    assert gh.UA == eservices_ajax.UA == waqf_service.UA == BROWSER_UA


PLACE = {"survey_no": "10", "sub_division": "3", "reg_district": "Chengalpattu", "sro": "Gooduvancheri",
         "reg_village": "Adhanoor"}


def test_lookup_uses_http_and_picks_the_subdivision(portal, monkeypatch):
    monkeypatch.setattr(gs, "_lookup_browser", lambda *a: pytest.fail("the browser must not run"))
    r = gs.lookup(PLACE)
    assert r["status"] == "success" and r["via"] == "http" and r["best"]["survey"] == "10/3" and r["exact_subdiv"]
    assert r["place"] == {"reg_district": "Chengalpattu", "sro": "Gooduvancheri", "reg_village": "Adhanoor"}
    assert r["stamp_duty_pct"] == gs.STAMP_DUTY_PCT


def test_lookup_falls_back_to_the_browser_when_the_portal_fails(monkeypatch):
    def broken(*a):
        raise FetchError("tnreginet.gov.in returned HTTP 503", 502)
    monkeypatch.setattr(gs.guideline_http, "search", broken)
    monkeypatch.setattr(gs, "_lookup_browser", lambda payload, survey, *place: {"status": "success", "via": "browser"})
    assert gs.lookup(PLACE)["via"] == "browser"


@pytest.mark.parametrize("mode,status", [("http", 502), ("auto", 400)])
def test_lookup_does_not_fall_back_when_told_or_when_the_input_is_wrong(monkeypatch, mode, status):
    monkeypatch.setenv("GUIDELINE_MODE", mode)

    def fail(*a):
        raise FetchError("no", status)
    monkeypatch.setattr(gs.guideline_http, "search", fail)
    monkeypatch.setattr(gs, "_lookup_browser", lambda *a: pytest.fail("the browser must not run"))
    with pytest.raises(FetchError):
        gs.lookup(PLACE)


def test_browser_mode_skips_http(monkeypatch):
    monkeypatch.setenv("GUIDELINE_MODE", "browser")
    monkeypatch.setattr(gs.guideline_http, "search", lambda *a: pytest.fail("http must not run"))
    monkeypatch.setattr(gs, "_lookup_browser", lambda *a: {"via": "browser"})
    assert gs.lookup(PLACE)["via"] == "browser"


def test_no_rows_is_a_none_answer():
    r = gs._answer(PLACE, "10", ("D", "S", "V"), [], [], "http")
    assert r["status"] == "none" and "survey 10 in V" in r["message"] and r["place"]["sro"] == "S"


def test_survey_with_letters_goes_to_the_browser_form(monkeypatch):
    monkeypatch.delenv("GUIDELINE_MODE", raising=False)
    monkeypatch.setattr(gs.guideline_http, "search", lambda *a: pytest.fail("http takes digits only"))
    monkeypatch.setattr(gs, "_lookup_browser", lambda payload, survey, *place: {"status": "success", "via": "browser"})
    assert gs.lookup({**PLACE, "survey_no": "12A"})["via"] == "browser"
