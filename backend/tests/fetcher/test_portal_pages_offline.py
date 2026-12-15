from datetime import date

import _targets
import pytest
from playwright.sync_api import sync_playwright

shared = _targets.load("eservices_shared")
ec = _targets.load("ec_service")


@pytest.fixture(scope="module")
def page():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        ctx = browser.new_context()
        pg = ctx.new_page()
        yield pg
        browser.close()


ESERVICES_FORM = """
<select id="districtCode"><option value="">--Select--</option>
  <option value="12">Coimbatore</option><option value="22">Pudukkottai</option></select>
<select id="talukCode"><option value="">--Select--</option></select>
<select id="villageCode"><option value="">--Select--</option></select>
<script>(function(){
const TALUK = {"22": [["14/Y","Illupur"],["11/Y","Kulathur"]], "12": [["13/Y","Perur"]]};
const VILLAGE = {"14/Y": [["036","Vilathupatty"],["025","Annavasal"]], "11/Y": [["001","Kulathur"]], "13/Y": [["012","Perur"]]};
function fill(sel, items){ sel.length = 1; (items||[]).forEach(([v,t]) => sel.add(new Option(t, v))); }
document.getElementById("districtCode").onchange = e => fill(document.getElementById("talukCode"), TALUK[e.target.value]);
document.getElementById("talukCode").onchange = e => fill(document.getElementById("villageCode"), VILLAGE[e.target.value]);
})();</script>"""


def picked(page):
    return [page.locator(s).input_value() for s in ("#districtCode", "#talukCode", "#villageCode")]


def test_fill_location_by_codes_with_suffix_variant(page):
    page.set_content(ESERVICES_FORM)
    shared.fill_location(page, {"district_code": "22", "district": "Pudukkottai",
                                "taluk_code": "14", "taluk": "Illupur",
                                "village_code": "036", "village": "Vilathuppatti"})
    assert picked(page) == ["22", "14/Y", "036"]


def test_fill_location_falls_back_to_label_and_spelling(page):
    page.set_content(ESERVICES_FORM)
    shared.fill_location(page, {"district_code": "99", "district": "pudukkottai",
                                "taluk_code": "98", "taluk": "Kulathur",
                                "village_code": "97", "village": "Kulathur"})
    assert picked(page) == ["22", "11/Y", "001"]
    page.set_content(ESERVICES_FORM)
    shared.fill_location(page, {"district_code": "22", "taluk_code": "14", "village_code": "777",
                                "village": "Vilathuppatti"})
    assert picked(page) == ["22", "14/Y", "036"]


def test_choose_option_empty_code_matches_blank_placeholder(page):
    page.set_content(ESERVICES_FORM)
    shared.choose_option(page.locator("#districtCode"), "", "Pudukkottai", "district")
    assert page.locator("#districtCode").input_value() == ""


def test_choose_option_unknown_raises_400(page):
    page.set_content(ESERVICES_FORM)
    from core.errors import FetchError

    with pytest.raises(FetchError) as e:
        shared.choose_option(page.locator("#districtCode"), "55", "Nowhere", "district")
    assert e.value.status_code == 400
    assert "not in the portal's list now" in str(e.value)


AVAILABILITY_POPUP = """
<div id="dlg">Data Availability Period for Village Vilathuppatty Annavasal Sub Registrar Office :
  From 01-Jan-1975 To 30-Oct-2026
  <button onclick="document.getElementById('dlg').remove(); window.__okClicked = true">Ok</button></div>"""


def test_availability_popup_is_read_and_dismissed(page):
    page.set_content(AVAILABILITY_POPUP)
    assert ec._read_availability_popup(page) == (date(1975, 1, 1), date(2026, 10, 30))
    assert page.evaluate("window.__okClicked") is True
    assert page.locator("#dlg").count() == 0


def test_availability_popup_absent_returns_none(page):
    page.set_content("<p>EC search form</p>")
    assert ec._read_availability_popup(page) is None


def test_clamp_to_availability():
    got = ec._clamp(date(1990, 1, 1), date(2026, 11, 4), (date(1975, 1, 1), date(2026, 10, 30)))
    assert got == (date(1990, 1, 1), date(2026, 10, 30))


RESULT_LINKS = """
<p>Click Here to know data availability period <a href="#" id="avail">Click Here</a></p>
<p style="display:none"><a href="#" id="hidden">Click Here</a></p>
<p>Your EC is ready. <a href="#" id="dl">Click Here</a> to download.</p>"""


def test_mark_result_link_skips_availability_and_hidden(page):
    page.set_content(RESULT_LINKS)
    assert page.evaluate(ec._MARK_RESULT_LINK_JS) is True
    assert page.locator("[data-ecdl]").count() == 1
    assert page.locator("[data-ecdl]").get_attribute("id") == "dl"


def test_mark_result_link_false_when_only_availability_link(page):
    page.set_content('<p>Click Here to know data availability period <a href="#">Click Here</a></p>')
    assert page.evaluate(ec._MARK_RESULT_LINK_JS) is False
    assert page.locator("[data-ecdl]").count() == 0
