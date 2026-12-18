import re

import _targets
import pytest

bridge = _targets.load("bridge")


class FakeHandler:
    def __init__(self):
        self.sent = None

    def send_json(self, obj, code=200):
        self.sent = (code, obj)


def call(method, kind, rest, body=None):
    h = FakeHandler()
    handled = bridge.handle(h, method, kind, rest, "", body)
    return handled, h.sent


@pytest.mark.parametrize(
    "method,kind,rest,code,detail",
    [
        ("GET", "ec", "loans/not-a-sid!", 400, "Invalid search id."),
        ("GET", "ec", "loans/short", 400, "Invalid search id."),
        ("GET", "patta", "loans/12345678", 400, "Invalid search id."),
        ("POST", "ec", "loans/12345678", 400, "Invalid search id."),
        ("GET", "ec", "download/xx", 400, "Invalid download id."),
        ("POST", "ec", "download/12345678", 400, "Invalid download id."),
        ("GET", "fmb", "results/..%2Fsecret.pdf", 400, "Invalid file name."),
        ("GET", "fmb", "results/../x.pdf", 400, "Invalid file name."),
        ("GET", "fmb", "results/a.txt", 400, "Invalid file name."),
        ("GET", "ec", "results/a.pdf", 400, "Invalid file name."),
        ("POST", "fmb", "results/a.pdf", 400, "Invalid file name."),
        ("GET", "ec", "nope", 404, "Unknown document endpoint: GET ec/nope."),
        ("POST", "ec", "hierarchy", 404, "Unknown document endpoint: POST ec/hierarchy."),
        ("GET", "report", "summary", 404, "Unknown document endpoint: GET report/summary."),
    ],
)
def test_rejected(method, kind, rest, code, detail):
    handled, sent = call(method, kind, rest)
    assert handled is True
    assert sent == (code, {"detail": detail})


def test_unknown_kind_not_handled():
    handled, sent = call("GET", "foo", "hierarchy")
    assert handled is False and sent is None


def test_whitelist_is_unchanged():
    assert bridge.PREFIX == {"ec": "/api/ec", "patta": "/api/view-patta", "fmb": "/api/fmb", "report": "/api/report",
                             "upload": "/api/upload", "areg": "/api/a-register", "tslr": "/api/tslr", "waqf": "/api/waqf",
                             "hrce": "/api/hrce", "tngis": "/api/tngis", "guideline": "/api/guideline",
                             "ecourts": "/api/ecourts", "ap": "/api/ap"}
    assert bridge.ALLOWED["hrce"] == {("POST", "start"), ("POST", "captcha"), ("POST", "send-otp"), ("POST", "submit-otp")}
    assert bridge.ALLOWED["ecourts"] == {("POST", "start"), ("POST", "captcha"), ("POST", "search"), ("POST", "close")}
    assert bridge.ALLOWED["ap"] == {("GET", "links"), ("GET", "sros"), ("POST", "ec-start"), ("POST", "ec-submit"), ("POST", "temple")}
    assert bridge.ALLOWED["report"] == {("POST", "summary")}
    assert bridge.ALLOWED["ec"] == {("GET", "hierarchy"), ("GET", "villages"), ("GET", "document-sros"),
                                    ("GET", "find-village"), ("POST", "start-search"), ("POST", "submit-captcha")}
    otp_flow = {("GET", "hierarchy"), ("GET", "villages"), ("POST", "start-search"),
                ("POST", "send-otp"), ("POST", "submit-otp")}
    assert bridge.ALLOWED["fmb"] == otp_flow
    assert bridge.ALLOWED["patta"] == otp_flow | {("GET", "subdivisions")}


def test_id_patterns():
    assert bridge.SID_RE.match("0123abcd-4567-89ef-0123-456789abcdef")
    assert not bridge.SID_RE.match("../etc")
    assert bridge.FILE_RE.match("FMB_Pudukkottai_Iluppur_036_369.pdf")
    assert not bridge.FILE_RE.match("a/b.pdf") and not bridge.FILE_RE.match("a.PDF.exe")
    assert re.compile(r"^[\w.()\-]{1,200}\.pdf$").pattern == bridge.FILE_RE.pattern
