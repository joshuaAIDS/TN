"""Unit tests for shared institution_lands helpers and HR&CE service guards."""
import importlib

import _targets  # noqa: F401
import pytest

from core.errors import FetchError

inst = importlib.import_module("services.institution_lands")
hrce = importlib.import_module("services.hrce_service")


def test_parse_land_rows_and_match_lands():
    html = """
    <table>
      <tr><td>1.</td><td>Patta</td><td>Details</td><td>Chennai</td><td>Ambattur</td><td>Korattur</td><td>-</td><td>-</td><td>-</td><td>Rural</td><td>-</td><td>148</td><td>1A</td><td>0.45</td><td>512</td></tr>
      <tr><td>2.</td><td>Patta</td><td>Details</td><td>Chennai</td><td>Ambattur</td><td>Korattur</td><td>-</td><td>-</td><td>-</td><td>Rural</td><td>-</td><td>148</td><td>2</td><td>0.20</td><td>513</td></tr>
    </table>
    """
    rows = inst.parse_land_rows(html)
    assert len(rows) == 2
    assert rows[0]["village"] == "Korattur" and rows[0]["survey"] == "148" and rows[0]["subdiv"] == "1A"

    tagged = [{**r, "temple_id": "77", "temple_name": "Arulmigu Sivan"} for r in rows]
    hit = inst.match_lands(
        {"district": "Chennai", "taluk": "Ambattur", "village": "Korattur", "survey_no": "148", "sub_division": "1A"},
        "village",
        [{"temple_id": "77"}],
        1,
        tagged,
        found_status="hrce",
        source=hrce.SOURCE,
    )
    assert hit["status"] == "hrce"
    assert len(hit["matches"]) == 1
    assert hit["matches"][0]["temple_id"] == "77"
    assert len(hit["check"]) == 1  # survey 148/2 is flagged as different sub-division

    clear = inst.match_lands(
        {"district": "Chennai", "taluk": "Ambattur", "village": "Korattur", "survey_no": "999", "sub_division": ""},
        "village",
        [{"temple_id": "77"}],
        1,
        tagged,
        found_status="hrce",
        source=hrce.SOURCE,
    )
    assert clear["status"] == "clear"
    assert clear["matches"] == []


def test_hrce_start_requires_district_code():
    with pytest.raises(FetchError) as e:
        hrce.start({}, {"district": "Chennai", "survey_no": "1"})
    assert e.value.status_code == 400


def test_hrce_send_otp_validates_mobile_and_captcha():
    state = {"page": object(), "alerts": []}
    with pytest.raises(FetchError) as e1:
        hrce.send_otp(state, {"mobile_no": "123", "captcha_text": "ABCD"})
    assert e1.value.status_code == 400

    with pytest.raises(FetchError) as e2:
        hrce.send_otp(state, {"mobile_no": "9876543210", "captcha_text": ""})
    assert e2.value.status_code == 400


def test_hrce_captcha_returns_data_url():
    class FakeImg:
        def wait_for(self, **kw): pass
        def screenshot(self): return b"\x89PNG\r\n\x1a\n"
    class FakeLoc:
        first = FakeImg()
    class FakePage:
        def locator(self, s): return FakeLoc()
        def wait_for_function(self, *a, **kw): pass
    out = hrce._captcha_b64(FakePage())
    assert out.startswith("data:image/png;base64,")
