import json
import socket
import threading
from http.server import ThreadingHTTPServer

import _targets  # noqa: F401  (puts the fetcher on sys.path)
import pytest

from core.errors import FetchError
from services.ecourts_service import flow
from services.ecourts_service.districts import find_district, parse_complex, suggest_complex
from services.ecourts_service.matching import (Person, best_match, parse_person, score_party, search_term,
                                               split_people)
from services.ecourts_service.results import parse_history, parse_party_list, split_parties

# ---------------------------------------------------------------- name matching


def test_parse_person_initial_and_father():
    p = parse_person("R. Ramasamy S/o Rajendran")
    assert p.initials == ("r",)
    assert p.father_initials == ("r",)
    assert p.names == parse_person("Ramasamy").names
    assert p.father == parse_person("Rajendran").names


def test_parse_person_tamil_matches_english_spelling():
    assert parse_person("ராமசாமி").names == parse_person("Ramasamy").names


def test_spelling_variants_are_one_name():
    assert parse_person("Ramaswamy").names == parse_person("Ramasamy").names
    assert score_party(parse_person("Muthukrishnan"), parse_person("Muthu Krishnan"))["level"] == "medium"


@pytest.mark.parametrize("want,got,level", [
    ("Ramasamy S/o Rajendran", "R. Ramasamy", "high"),             # initial = father's name
    ("Ramasamy S/o Rajendran", "Ramasamy S/o Rajendran", "high"),
    ("R. Ramasamy", "Ramasamy", "medium"),                          # nothing to compare the father with
    ("Ramasamy S/o Rajendran", "S. Ramasamy", "low"),               # different initial: namesake
    ("Ramasamy S/o Rajendran", "Ramasamy S/o Subramanian", "low"),
    ("Ramasamy", "Ramasamy Gounder", "low"),                        # only part of the name
    ("Ramasamy S/o Rajendran", "R. Ramasamy Gounder", "medium"),
    ("Ramasamy", "Rameshkumar", "none"),                            # portal substring hit
    ("", "Ramasamy", "none"),
])
def test_score_levels(want, got, level):
    assert score_party(parse_person(want), parse_person(got))["level"] == level


def test_separate_father_field_is_used():
    want = parse_person("Ramasamy", father="Rajendran")
    assert score_party(want, parse_person("R. Ramasamy"))["level"] == "high"
    assert score_party(want, parse_person("K. Ramasamy"))["level"] == "low"


def test_split_people_drops_others_and_numbers():
    assert split_people("1. Ramasamy 2. Muthu and 3 others") == ["Ramasamy", "Muthu"]
    assert split_people("Ramasamy S/o Rajendran, Pudukkottai") == ["Ramasamy S/o Rajendran, Pudukkottai"]


def test_best_match_reports_side_and_party():
    parties = [{"name": "Muthu", "source": "EC claimant"}, {"name": "R. Ramasamy", "source": "Patta owner"}]
    hit = best_match(parties, "State rep by Inspector of Police", "K. Velu and R. Ramasamy")
    assert (hit["level"], hit["side"], hit["source"], hit["named"]) == ("high", "respondent", "Patta owner", "R. Ramasamy")
    assert best_match(parties, "Indian Bank", "Kannan")["level"] == "none"


def test_search_term_takes_longest_own_word():
    assert search_term("R. Ramasamy S/o Rajendranathan") == "Ramasamy"
    assert search_term("Thiru K. Velu") == "Velu"
    assert search_term("ராமசாமி") == "Ramasam"
    assert search_term("பிச்சை") == "Pich"
    assert search_term("R.") == ""


def test_person_is_hashable_value():
    assert Person(names=("a",)) == Person(names=("a",))


# ---------------------------------------------------------------- result list and case history

PARTY_LIST = """
<h4>Total number of cases : 3</h4>
<table id="dispTable" class="table"><thead><tr><th>Sr No</th><th>Case Type/Case Number/Case Year</th>
<th>Petitioner Name versus Respondent Name</th><th>View</th></tr></thead><tbody>
<tr><td colspan="4" style="text-align:center">Principal District Munsif Court, Thirumayam</td></tr>
<tr><td>1</td><td>O.S./214/2019</td><td>R. RAMASAMY S/o RAJENDRAN<br>Vs<br>K. MUTHU AND 2 OTHERS</td>
<td><a href="#" onclick="viewHistory(201900002142019,'TNPD130002142019',13,'','CSpartyName',10,2,'1100023','CSpartyName')">View</a></td></tr>
<tr><td colspan="4">Sub Court, Thirumayam</td></tr>
<tr><td>2</td><td>E.P./38/2019</td><td>INDIAN BANK<br>Versus<br>S. RAMASAMY</td>
<td><a href="#" onclick="viewHistory(201900000382019,'TNPD230000382019',23,'','CSpartyName',10,2,'1100023','CSpartyName')">View</a></td></tr>
<tr><td>3</td><td>C.C.No.77/2019</td><td>STATE vs RAMESH KUMAR</td><td></td></tr>
</tbody></table>"""


def test_parse_party_list_reads_court_case_parties_and_cnr():
    cases = parse_party_list(PARTY_LIST)
    assert len(cases) == 3
    first, second, third = cases
    assert first == {"case": "O.S./214/2019", "case_type": "O.S.", "case_no": "214", "case_year": "2019",
                     "court": "Principal District Munsif Court, Thirumayam",
                     "petitioner": "R. RAMASAMY S/o RAJENDRAN", "respondent": "K. MUTHU AND 2 OTHERS",
                     "cnr": "TNPD130002142019"}
    assert (second["court"], second["respondent"], second["cnr"]) == ("Sub Court, Thirumayam", "S. RAMASAMY", "TNPD230000382019")
    assert (third["case_type"], third["case_no"], third["petitioner"], third["respondent"], third["cnr"]) == \
        ("", "C.C.No.77/2019", "STATE", "RAMESH KUMAR", "")


def test_parse_party_list_no_record_is_empty():
    assert parse_party_list("<span>Record Not Found</span>") == []


def test_parse_party_list_unreadable_page_is_an_error_not_a_clear_result():
    with pytest.raises(FetchError):
        parse_party_list("<center><strong>Welcome User Search Page not Found here</strong></center>")
    with pytest.raises(FetchError):
        parse_party_list("")


def test_split_parties_variants():
    assert split_parties("A\nVs\nB") == ("A", "B")
    assert split_parties("A versus B") == ("A", "B")
    assert split_parties("A only") == ("A only", "")


HISTORY = """
<table class="case_status_table"><tr><td><label>First Hearing Date</label></td><td><strong>: 03rd March 2019</strong></td></tr>
<tr><td><label>Next Hearing Date</label></td><td><strong>: 15th December 2026</strong></td></tr>
<tr><td><label>Case Stage</label></td><td><strong>: EVIDENCE</strong></td></tr>
<tr><td><label>Court Number and Judge</label></td><td><strong>: 1-Principal District Munsif</strong></td></tr></table>"""


def test_parse_history_labels():
    assert parse_history(HISTORY) == {"first_hearing": "03rd March 2019", "next_hearing": "15th December 2026",
                                      "stage": "EVIDENCE", "judge": "1-Principal District Munsif"}
    assert parse_history("") == {}


# ---------------------------------------------------------------- districts and complexes

def test_find_district_spellings():
    assert find_district("Pudukkottai") == ("2", "Pudukkottai")
    assert find_district("Pudukottai") == ("2", "Pudukkottai")
    assert find_district("Kanyakumari") == ("7", "Kanniyakumari")
    assert find_district("Villupuram") == ("10", "Viluppuram")
    assert find_district("Atlantis") == ("", "")


COMPLEXES = [parse_complex(v, n) for v, n in (
    ("1100021@9@N", "Magistrate Court, Keeranur"), ("1100023@13,23,31@N", "Combined Courts, Thirumayam"),
    ("1100026@2,5@N", "District Court Complex, Pudukkottai"), ("1100333@21@Y", "DM cum JM Court, Illuppur"))]


def test_parse_complex_flag():
    assert COMPLEXES[0]["needs_establishment"] is False
    assert COMPLEXES[3]["needs_establishment"] is True


def test_suggest_complex_taluk_then_district_then_first():
    assert suggest_complex(COMPLEXES, "Thirumayam", "Pudukkottai") == "1100023@13,23,31@N"
    assert suggest_complex(COMPLEXES, "Kulathur", "Pudukkottai") == "1100026@2,5@N"
    assert suggest_complex(COMPLEXES[:2], "Kulathur", "Pudukkottai") == "1100021@9@N"
    assert suggest_complex([], "", "") == ""


# ---------------------------------------------------------------- flow (portal faked)

REQUEST = {"complex": "1100023@13,23,31@N", "party_name": "Ramasamy", "year": "2019", "case_status": "Pending",
           "captcha_text": "ab12cd", "parties": [{"name": "Ramasamy S/o Rajendran", "source": "Patta owner"}]}


@pytest.mark.parametrize("change,message", [
    ({"party_name": "Ra"}, "at least 3 letters"),
    ({"year": "19"}, "registration year"),
    ({"year": "1900"}, "registration year"),
    ({"case_status": "Open"}, "Pending, Disposed or Both"),
    ({"captcha_text": " "}, "captcha"),
])
def test_check_request_rejects(change, message):
    with pytest.raises(FetchError) as e:
        flow.check_request({**REQUEST, **change})
    assert e.value.status_code == 400 and message in str(e.value)


def test_check_request_cleans_name():
    assert flow.check_request({**REQUEST, "party_name": " R.  Rama-samy "})[0] == "R Rama samy"


@pytest.fixture
def fake_portal(monkeypatch):
    calls = {"submit": [], "history": [], "reopen": 0}
    answer = {"value": {"status": 1, "party_data": PARTY_LIST}}
    monkeypatch.setattr(flow.portal, "submit_party", lambda page, *a: calls["submit"].append(a) or answer["value"])
    monkeypatch.setattr(flow.portal, "captcha_b64", lambda page: "NEXT")
    monkeypatch.setattr(flow.portal, "read_history_html", lambda page, cnr: calls["history"].append(cnr) or HISTORY)

    def reopen(page, value):
        calls["reopen"] += 1
        return "REOPENED"

    monkeypatch.setattr(flow.portal, "open_party_form", reopen)
    state = {"page": object(), "district": "Pudukkottai", "searches": 0,
             "complex": parse_complex("1100023@13,23,31@N", "Combined Courts, Thirumayam")}
    return state, calls, answer


def test_search_scores_reads_history_of_confident_matches_and_returns_next_captcha(fake_portal):
    state, calls, _ = fake_portal
    out = flow.search(state, REQUEST)
    s = out["search"]
    assert out["status"] == "done" and out["captcha_image_base64"] == "REOPENED"
    assert calls["submit"] == [("Ramasamy", "2019", "Pending", "ab12cd")]
    assert calls["history"] == ["TNPD130002142019"]                       # only the confident match
    assert [c["match"]["level"] for c in s["cases"]] == ["high", "low", "none"]
    assert s["cases"][0]["next_hearing"] == "15th December 2026" and s["cases"][0]["status"] == "Pending"
    assert s["verdict"] == "pending_case"
    assert s["counts"] == {"cases": 3, "none": 1, "low": 1, "medium": 0, "high": 1}
    assert s["source_url"].startswith("https://services.ecourts.gov.in/") and s["fetched_at"].endswith("+00:00")
    assert (s["complex"], s["year"], s["case_status"]) == ("Combined Courts, Thirumayam", "2019", "Pending")
    assert state["searches"] == 1


def test_search_captcha_wrong_keeps_count(fake_portal):
    state, calls, answer = fake_portal
    answer["value"] = {"status": 0}
    out = flow.search(state, REQUEST)
    assert out == {"status": "captcha_wrong", "message": "eCourts did not accept the captcha. Type the new one.",
                   "captcha_image_base64": "NEXT"}
    assert state["searches"] == 0


def test_search_no_record_is_no_match_without_history(fake_portal):
    state, calls, answer = fake_portal
    answer["value"] = {"status": 1, "party_data": "Record Not Found"}
    out = flow.search(state, {**REQUEST, "case_status": "Both"})
    assert out["search"]["verdict"] == "no_match" and out["search"]["cases"] == []
    assert out["captcha_image_base64"] == "NEXT" and calls["history"] == []


def test_search_needs_captcha_for_that_complex_and_caps_searches(fake_portal):
    state, _, _ = fake_portal
    with pytest.raises(FetchError) as e:
        flow.search(state, {**REQUEST, "complex": "1100021@9@N"})
    assert e.value.status_code == 409
    state["searches"] = flow.MAX_SEARCHES_PER_SESSION
    with pytest.raises(FetchError) as e:
        flow.search(state, REQUEST)
    assert e.value.status_code == 429


def test_verdict_disposed_or_unknown_match_needs_confirmation():
    case = lambda level, status: {"match": {"level": level}, "status": status}
    assert flow.verdict([case("high", "Disposed")]) == "possible_match"
    assert flow.verdict([case("medium", "")]) == "possible_match"
    assert flow.verdict([case("low", "Pending")]) == "possible_match"
    assert flow.verdict([case("none", "Pending")]) == "no_match"
    assert flow.verdict([case("medium", "Pending")]) == "pending_case"


# ---------------------------------------------------------------- mock fetcher through the bridge

class _Handler:
    def __init__(self):
        self.sent = None

    def send_json(self, obj, code=200):
        self.sent = (code, obj)


@pytest.fixture(scope="module")
def bridge_to_mock():
    mock = _targets.load_mock_fetcher()
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    srv = ThreadingHTTPServer(("127.0.0.1", port), mock.H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    bridge = _targets.load("bridge")
    previous, bridge.FETCHER_URL = bridge.FETCHER_URL, f"http://127.0.0.1:{port}"

    def call(rest, body):
        h = _Handler()
        assert bridge.handle(h, "POST", "ecourts", rest, "", json.dumps(body).encode())
        return h.sent

    yield call
    bridge.FETCHER_URL = previous
    srv.shutdown()


def test_mock_flow_through_bridge(bridge_to_mock):
    call = bridge_to_mock
    code, start = call("start", {"district": "Pudukkottai", "taluk": "Thirumayam",
                                 "parties": [{"name": "R. Ramasamy", "source": "Patta owner"}]})
    assert code == 200 and start["complex"] == "1100023@13,23,31@N" and start["captcha_image_base64"]
    assert start["parties"][0]["search_term"] == "Ramasamy"
    sid = start["session_id"]
    body = {"session_id": sid, "complex": start["complex"], "party_name": "Ramasamy", "year": "2019",
            "case_status": "Pending"}
    assert call("search", {**body, "captcha_text": "WRONG"})[1]["status"] == "captcha_wrong"
    code, done = call("search", {**body, "captcha_text": "ABCD"})
    assert done["status"] == "done" and done["search"]["verdict"] == "pending_case"
    assert [c["match"]["level"] for c in done["search"]["cases"]] == ["high", "low", "none"]
    assert call("search", {**body, "party_name": "Nobody", "captcha_text": "ABCD"})[1]["search"]["verdict"] == "no_match"
    assert call("close", {"session_id": sid}) == (200, {"status": "closed"})
