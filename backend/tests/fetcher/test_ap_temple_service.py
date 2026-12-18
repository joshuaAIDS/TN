"""Unit tests for AP Temple / Section 22-A lookup service (services/ap_temple_service.py)."""
import importlib

import _targets  # noqa: F401
import pytest

from core.errors import FetchError

ap_temple = importlib.import_module("services.ap_temple_service")


def _fake_api(monkeypatch):
    ap_temple._CACHE.clear()
    responses = {
        "getDist": [
            {"DISTRICT_CODE": "08", "DISTRICT_NAME": "PRAKASAM"},
            {"DISTRICT_CODE": "21", "DISTRICT_NAME": "BAPATLA"},
        ],
        "getMandal?DISTRICT_CODE=08": [{"DISTRICT_CODE": "08", "MANDAL_CODE": "10", "MANDAL_NAME": "ONGOLE"}],
        "getMandal?DISTRICT_CODE=21": [{"DISTRICT_CODE": "21", "MANDAL_CODE": "25", "MANDAL_NAME": "MARTUR"}],
        "getVillage?DISTRICT_CODE=21&MANDAL_CODE=25": [{"VILLAGE_NAME": "VALAPARLA", "WEBLAND_CODE": "0820008"}],
        "getProbhitedRuralReport?&VILL_CODE=0820008": [
            {
                "SURVEY_NO": "44",
                "SUB_SURVEY_NO": None,
                "EXTENT": 6.0,
                "NOTI_GAZ_NO": "RC.NO.M2/9576/2016",
                "NOTI_GAZ_DT": "04-06-2016",
                "OTH_REF": "-",
                "H_NAME": "SRI RAJA MALLESWARA SWAMY TEMPLE VALAPARLA",
            },
            {
                "SURVEY_NO": "457",
                "SUB_SURVEY_NO": "2",
                "EXTENT": 10.6,
                "NOTI_GAZ_NO": "RC/E5/490/2016",
                "NOTI_GAZ_DT": "11-07-2017",
                "OTH_REF": "DISTRICT COLLECTOR",
                "H_NAME": "-",
            },
        ],
        "section22A/adangal?villageCode=0820008": [],
    }
    monkeypatch.setattr(ap_temple, "_get_json", lambda path: responses.get(path, []))


def test_split_district_and_temple_match(monkeypatch):
    _fake_api(monkeypatch)
    r = ap_temple.lookup_temple_land({"district": "Prakasam", "taluk": "Martur", "village": "Valaparla", "survey_no": "44"})
    assert r["status"] == "hrce"
    assert r["state"] == "AP"
    assert r["resolved"]["district"] == "BAPATLA"
    assert len(r["matches"]) == 1
    assert "SWAMY TEMPLE" in r["matches"][0]["temple_name"]


def test_non_temple_22a_entry_returns_check(monkeypatch):
    _fake_api(monkeypatch)
    r = ap_temple.lookup_temple_land({"district": "Prakasam", "taluk": "Martur", "village": "Valaparla", "survey_no": "457"})
    assert r["status"] == "check"
    assert len(r["matches"]) == 0
    assert len(r["check"]) == 1
    assert "DISTRICT COLLECTOR" in r["check"][0]["why"]


def test_clear_survey_returns_clear(monkeypatch):
    _fake_api(monkeypatch)
    r = ap_temple.lookup_temple_land({"district": "Prakasam", "taluk": "Martur", "village": "Valaparla", "survey_no": "999"})
    assert r["status"] == "clear"
    assert r["institutions_found"] == 1


def test_missing_fields_raises_400():
    with pytest.raises(FetchError) as e:
        ap_temple.lookup_temple_land({"district": "Prakasam", "village": "Valaparla"})
    assert e.value.status_code == 400
