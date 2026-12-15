"""Session routing, file paths, browser start-up and bounded per-session state."""
import asyncio

import _targets  # noqa: F401  (puts the fetcher on sys.path)
import pytest
from fastapi import HTTPException

from core import browser as core_browser
from core import http, session_store
from core.errors import FetchError
from services import fmb_service
from services.eservices_shared.be_gentle import be_gentle
from services.eservices_shared import rate_state
from services.tngis_service.browser import capture as tngis_capture
from services.tngis_service.state import S


def test_start_flow_maps_a_full_session_store_to_503(monkeypatch):
    monkeypatch.setattr(session_store, "_sessions", {f"s{i}": {} for i in range(session_store.MAX_SESSIONS)})
    monkeypatch.setattr(session_store, "cleanup_stale_sessions", lambda: None)
    with pytest.raises(HTTPException) as e:
        asyncio.run(http.start_flow(lambda state, params: {}, {}))
    assert e.value.status_code == 503


def test_start_flow_closes_the_session_when_the_first_step_fails():
    def boom(state, params):
        state["page"] = None
        raise FetchError("portal down", 502)

    before = set(session_store._sessions)
    with pytest.raises(HTTPException) as e:
        asyncio.run(http.start_flow(boom, {}))
    assert e.value.status_code == 502 and set(session_store._sessions) == before


def test_run_step_on_an_unknown_session_is_404():
    with pytest.raises(HTTPException) as e:
        asyncio.run(http.run_step("no-such-session", lambda state: {}))
    assert e.value.status_code == 404


def test_file_response_for_a_missing_file_is_404(tmp_path):
    with pytest.raises(HTTPException) as e:
        http.file_response(str(tmp_path / "gone.pdf"))
    assert e.value.status_code == 404
    with pytest.raises(HTTPException):
        http.file_response("")


def test_fmb_file_name_is_safe_for_slashes_and_spaces():
    name = fmb_service.result_filename({"district": "Pudukkottai", "taluk": "Illupur",
                                        "village": "Vilathu patti", "survey_no": "148/1"})
    assert name == "FMB_Pudukkottai_Illupur_Vilathu_patti_148_1.pdf"
    assert fmb_service.result_path(name).endswith(name)


@pytest.mark.parametrize("name", ["..", "..\\..\\secret.txt", "a/b.pdf", "", ".env"])
def test_fmb_result_path_rejects_traversal(name):
    assert fmb_service.result_path(name) == ""


def test_open_session_browser_keeps_what_started_so_it_can_be_closed(monkeypatch):
    class FakePlaywright:
        stopped = False

        def stop(self):
            self.stopped = True

    class FakeBrowser:
        def new_context(self, **kw):
            raise RuntimeError("no context")

    monkeypatch.setattr(core_browser, "sync_playwright", lambda: type("P", (), {"start": lambda self: FakePlaywright()})())
    state = {}
    with pytest.raises(FetchError) as e:
        core_browser.open_session_browser(state, lambda pw: FakeBrowser())
    assert e.value.status_code == 500
    assert isinstance(state["playwright"], FakePlaywright) and isinstance(state["browser"], FakeBrowser)


class FakeContext:
    def __init__(self):
        self.handlers, self.pages = {}, []

    def on(self, event, fn):
        self.handlers.setdefault(event, []).append(fn)

    def emit(self, event, arg=None):
        for fn in self.handlers.get(event, []):
            fn(arg)


def test_be_gentle_forgets_a_context_when_it_closes():
    ctx = FakeContext()
    be_gentle(ctx)
    ctx.emit("response", type("R", (), {"status": 429, "url": "https://eservices.tn.gov.in/x"})())
    assert rate_state._rate_hits[id(ctx)] == 1 and rate_state._diag[id(ctx)]
    ctx.emit("close", ctx)
    assert id(ctx) not in rate_state._rate_hits and id(ctx) not in rate_state._diag


class TngisResp:
    status = 200

    def __init__(self, url, ct="image/png", size=None, length=None):
        self.url, self.read = url, 0
        self.headers = {"content-type": ct, **({"content-length": str(length)} if length is not None else {})}
        self._size = tngis_capture.MIN_BYTES + 1 if size is None else size

    def body(self):
        self.read += 1
        return b"x" * self._size


def test_tngis_capture_keeps_only_the_newest_files(monkeypatch):
    monkeypatch.setitem(S, "captured", {})
    monkeypatch.setitem(S, "capturing", True)
    for n in range(tngis_capture.MAX_CAPTURED + 15):
        tngis_capture._capture(TngisResp(f"https://tngis.tn.gov.in/doc/{n}.png"))
    assert len(S["captured"]) == tngis_capture.MAX_CAPTURED
    assert f"https://tngis.tn.gov.in/doc/{tngis_capture.MAX_CAPTURED + 14}.png" in S["captured"]
    assert "https://tngis.tn.gov.in/doc/0.png" not in S["captured"]


def test_tngis_capture_reads_nothing_unless_a_step_is_waiting_for_a_file(monkeypatch):
    monkeypatch.setitem(S, "captured", {})
    monkeypatch.setitem(S, "capturing", False)
    r = TngisResp("https://tngis.tn.gov.in/doc/fmb.pdf", "application/pdf")
    tngis_capture._capture(r)
    assert r.read == 0 and S["captured"] == {}
    tngis_capture.capture_on()
    tngis_capture._capture(r)
    assert list(S["captured"]) == ["https://tngis.tn.gov.in/doc/fmb.pdf"]
    tngis_capture.capture_off()
    assert S["capturing"] is False


@pytest.mark.parametrize("url", [
    "https://tngis.tn.gov.in/tiles/basemap/12/2950/1870.png",
    "https://tile.example.org/15/23456/15432.jpg",
    "https://tngis.tn.gov.in/geoserver/gwc/service/wmts?SERVICE=WMTS&REQUEST=GetTile&LAYER=x",
    "https://tngis.tn.gov.in/captcha/image.png",
])
def test_tngis_capture_skips_map_tiles_and_the_captcha(monkeypatch, url):
    monkeypatch.setitem(S, "captured", {})
    monkeypatch.setitem(S, "capturing", True)
    r = TngisResp(url)
    tngis_capture._capture(r)
    assert r.read == 0 and S["captured"] == {}


def test_tngis_capture_skips_small_files_by_their_header(monkeypatch):
    monkeypatch.setitem(S, "captured", {})
    monkeypatch.setitem(S, "capturing", True)
    r = TngisResp("https://tngis.tn.gov.in/icons/pin.png", length=800)
    tngis_capture._capture(r)
    assert r.read == 0 and S["captured"] == {}


def test_tngis_notes_the_viewers_login_answer(monkeypatch):
    monkeypatch.setitem(S, "login_resp", None)
    monkeypatch.setitem(S, "capturing", False)
    r = TngisResp("https://tngis.tn.gov.in/api/user/login", "application/json")
    r.request = type("Q", (), {"method": "POST"})()
    tngis_capture._capture(r)
    assert S["login_resp"][0] == 200
    r.request.method = "GET"
    monkeypatch.setitem(S, "login_resp", None)
    tngis_capture._capture(r)
    assert S["login_resp"] is None


def test_tngis_login_confirmation():
    from services.tngis_service.login.submit_login import GONE_POLLS, login_confirmed

    form = {"cap": True, "pass": False, "out": False}
    gone = {"cap": False, "pass": False, "out": False}
    assert not login_confirmed(form, 0, (200, 10.0), 5.0)                  # form still showing
    assert login_confirmed(gone, 1, (200, 10.0), 5.0)                      # login request answered: at once
    assert not login_confirmed(gone, 1, (200, 1.0), 5.0)                   # an answer from before this submit
    assert not login_confirmed(gone, 1, (401, 10.0), 5.0)
    assert login_confirmed(gone, GONE_POLLS, None, 5.0)                    # form stayed gone long enough
    assert login_confirmed({**gone, "out": True}, 1, None, 5.0)            # logout link showing


def test_tngis_map_wait_follows_what_worked_last_time():
    from services.tngis_service.config import MAP_WAIT_S
    from services.tngis_service.viewer.open_viewer import KNOWN_MAP_WAIT_S, map_wait_s

    assert map_wait_s(None) == MAP_WAIT_S
    assert map_wait_s("map") == KNOWN_MAP_WAIT_S
    assert map_wait_s("locate") == 0


def test_tngis_warm_up_is_off_under_pytest(monkeypatch):
    from services.tngis_service.login.warm_up import warm_up, warm_up_wanted

    monkeypatch.setenv("GIS_MOBILE", "9876543210")
    monkeypatch.setenv("GIS_PASSWORD", "x")
    assert warm_up_wanted() is False
    assert warm_up() == {"status": "skipped"}
