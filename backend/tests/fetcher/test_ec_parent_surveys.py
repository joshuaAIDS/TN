"""EC: parent surveys go into the same TNREGINET search as extra survey rows (one captcha)."""
import _targets
import pytest
from playwright.sync_api import sync_playwright

import parcel_store

ec = _targets.load("ec_service")

CASES = [("148", "1A2", ["1A", "1", ""]), ("148", "1", [""]), ("148", "", []), ("148", "-", []),
         ("148", "1/A", ["1", ""]), ("280A", "2b", ["2", ""])]


@pytest.mark.parametrize("survey,sub,parents", CASES)
def test_parent_subdivisions(survey, sub, parents):
    assert ec._parent_subdivisions(sub) == parents


@pytest.mark.parametrize("survey,sub,parents", CASES)
def test_same_rule_as_the_map_server(survey, sub, parents):
    whole = f"{survey}/{sub}" if sub.strip("-") else survey
    expected = [whole.upper()] + [f"{survey}/{p}".upper() if p else survey for p in parents]
    assert parcel_store.survey_lineage(whole) == expected


EC_FORM = """
<input id="txt_SurveyNo"><input id="txt_SubDivisionNo">
<button id="btn_AddSurvey" onclick="add()">Add</button>
<table id="rows"></table>
<script>
function add() {
  const s = document.getElementById('txt_SurveyNo'), d = document.getElementById('txt_SubDivisionNo');
  document.getElementById('rows').insertAdjacentHTML('beforeend', `<tr><td>${s.value}</td><td>${d.value || '--'}</td></tr>`);
  s.value = ''; d.value = '';
}
</script>"""


@pytest.fixture(scope="module")
def page():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        yield browser.new_page()
        browser.close()


def rows(page):
    return [r.split("\t") for r in page.locator("#rows tr").all_inner_texts()]


def test_parent_rows_are_added_to_the_same_search(page):
    page.set_content(EC_FORM)
    assert ec._add_parent_surveys(page, "148", "1A2") == ["148/1A", "148/1", "148"]
    assert rows(page) == [["148", "1A"], ["148", "1"], ["148", "--"]]


def test_no_sub_division_adds_nothing(page):
    page.set_content(EC_FORM)
    assert ec._add_parent_surveys(page, "148", "") == []
    assert rows(page) == []


def test_missing_add_button_keeps_the_main_search(page):
    page.set_content('<input id="txt_SurveyNo"><input id="txt_SubDivisionNo">')
    assert ec._add_parent_surveys(page, "148", "1A") == []
