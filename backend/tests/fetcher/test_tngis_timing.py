"""How long the TNGIS login and lookup steps wait, measured on a fake page with a virtual clock.

Every page.wait_for_timeout(ms) adds ms to page.clock instead of sleeping, so each test states the exact time a
step spends waiting, and the old figure it replaces. The portal's own response time is not part of this: for
real seconds on the live site run  python scripts/time_tngis.py  from backend/fetcher.
"""
import importlib
import time

import _targets  # noqa: F401  (puts the fetcher on sys.path)
import pytest

from services.tngis_service.state import S

capture = importlib.import_module("services.tngis_service.browser.capture")
submit = importlib.import_module("services.tngis_service.login.submit_login")
start = importlib.import_module("services.tngis_service.login.start_login")
warm = importlib.import_module("services.tngis_service.login.warm_up")
login_js = importlib.import_module("services.tngis_service.login.js")
viewer = importlib.import_module("services.tngis_service.viewer.open_viewer")
fmb = importlib.import_module("services.tngis_service.plot_lookup.read_fmb")
patta = importlib.import_module("services.tngis_service.plot_lookup.read_patta")
lookup_mod = importlib.import_module("services.tngis_service.plot_lookup.lookup")

FORM = {"cap": True, "pass": True, "out": False}     # login form on screen
GONE = {"cap": False, "pass": False, "out": False}   # form gone, nothing else known
OUT = {"cap": False, "pass": False, "out": True}     # logout link showing


class Loc:
    def __init__(self, page):
        self.page = page

    @property
    def first(self):
        return self

    def fill(self, value, timeout=None):
        self.page.filled.append(value)

    def press(self, key):
        self.page.on_submit()

    def click(self, timeout=None):
        self.page.on_submit()

    def is_visible(self):
        return self.page.captcha_visible


class FakePage:
    """Just enough of a Playwright page; `states` are the successive answers to the logged-in check."""

    def __init__(self, states=(GONE,), url="https://tngis.tn.gov.in/apps/gi_viewer/index.html"):
        self.clock, self.waits, self.filled, self.gotos, self.evals = 0, [], [], [], []
        self.states, self.url = list(states), url
        self.captcha_visible = True
        self.public_chosen = True
        self.locators = []
        self.on_submit = lambda: None
        self.on_wait = lambda clock: None

    def wait_for_timeout(self, ms):
        self.clock += ms
        self.waits.append(ms)
        self.on_wait(self.clock)

    def get_by_placeholder(self, pattern):
        return Loc(self)

    def locator(self, selector):
        self.locators.append(selector)
        return Loc(self)

    def goto(self, url, **kw):
        self.url = url
        self.gotos.append(url)

    def evaluate(self, js, arg=None):
        self.evals.append(js)
        if js == login_js._LOGGED_IN_JS:
            return self.states.pop(0) if len(self.states) > 1 else self.states[0]
        if js == start._PUBLIC_CHOSEN_JS:
            return self.public_chosen
        return False


@pytest.fixture(autouse=True)
def clean_state():
    saved = dict(S)
    S.update(captured={}, capturing=False, logged_in=False, login_at=0.0, form_at=0.0, login_resp=None,
             last_used=0.0, map_hint=None, map_mode=None, page=None)
    yield
    S.clear()
    S.update(saved)


# ---------------------------------------------------------------- login: after the captcha is typed

@pytest.fixture
def submit_env(monkeypatch):
    page = FakePage()
    opened = []
    monkeypatch.setattr(submit, "_ensure_browser", lambda: page)
    monkeypatch.setattr(submit, "_open_viewer", lambda p: opened.append(p))
    monkeypatch.setattr(submit, "_visible_message", lambda p: "")
    monkeypatch.setattr(submit, "_safe_captcha", lambda p: "data:image/png;base64,new")
    return page, opened


def test_login_answered_by_the_portal_is_confirmed_on_the_first_check(submit_env):
    page, opened = submit_env
    page.states = [GONE]
    page.on_submit = lambda: S.update(login_resp=(200, time.time() + 1))
    r = submit.submit_login("ab12")
    assert r["status"] == "logged_in" and S["logged_in"] and opened == [page]
    assert page.clock == submit.POLL_MS == 250        # before: at least 2000 ms (4 checks of 500 ms)


def test_login_without_an_answer_seen_waits_one_second_of_form_gone(submit_env):
    page, _ = submit_env
    page.states = [GONE]
    r = submit.submit_login("ab12")
    assert r["status"] == "logged_in"
    assert page.clock == submit.GONE_POLLS * submit.POLL_MS == 1000    # before: 2000 ms


def test_login_with_a_logout_link_is_confirmed_at_once(submit_env):
    page, _ = submit_env
    page.states = [OUT]
    assert submit.submit_login("ab12")["status"] == "logged_in"
    assert page.clock == 250


def test_login_form_redrawn_once_is_not_a_login(submit_env):
    page, _ = submit_env
    page.states = [GONE, FORM, GONE]                   # a quick redraw, then the form really closes
    assert submit.submit_login("ab12")["status"] == "logged_in"
    assert page.clock == (2 + submit.GONE_POLLS) * submit.POLL_MS


def test_wrong_captcha_is_reported_on_the_first_check_and_the_form_is_loaded_again(submit_env, monkeypatch):
    page, opened = submit_env
    page.states = [FORM]
    S["form_at"] = time.time()
    monkeypatch.setattr(submit, "_visible_message", lambda p: "Invalid captcha")
    r = submit.submit_login("bad")
    assert r == {"status": "login_failed", "message": "GI Viewer says: Invalid captcha",
                 "captcha_image_base64": "data:image/png;base64,new"}
    assert page.clock == 250 and not opened and S["form_at"] == 0.0


def test_login_that_never_goes_through_gives_up_after_20_seconds(submit_env):
    page, _ = submit_env
    page.states = [FORM]
    r = submit.submit_login("ab12")
    assert r["status"] == "login_failed" and r["captcha_image_base64"]
    assert page.clock == submit.MAX_POLLS * submit.POLL_MS == 20000


def test_empty_captcha_is_refused_before_anything_is_sent(submit_env):
    from core.errors import FetchError

    page, _ = submit_env
    with pytest.raises(FetchError):
        submit.submit_login("   ")
    assert page.clock == 0 and page.filled == []


# ---------------------------------------------------------------- login: before the captcha shows

@pytest.fixture
def start_env(monkeypatch):
    page = FakePage()
    filled = []
    monkeypatch.setattr(start, "_creds", lambda: ("9876543210", "pw"))
    monkeypatch.setattr(start, "_ensure_browser", lambda: page)
    monkeypatch.setattr(start, "_captcha_image", lambda p: "data:image/png;base64,cap")
    monkeypatch.setattr(start, "_fill_form", lambda p: filled.append(p))
    return page, filled


def test_prepared_form_skips_loading_the_site(start_env):
    page, filled = start_env
    S["form_at"] = time.time()
    r = start.start_login()
    assert r == {"status": "captcha", "captcha_image_base64": "data:image/png;base64,cap"}
    assert filled == [] and page.gotos == [] and page.clock == 0


def test_stale_or_missing_form_is_loaded_again(start_env, monkeypatch):
    page, filled = start_env
    S["form_at"] = time.time() - start.FORM_FRESH_S - 1
    start.start_login()
    assert filled == [page]
    filled.clear()
    S["form_at"] = time.time()
    page.captcha_visible = False                       # form gone from the screen
    start.start_login()
    assert filled == [page]


def test_already_logged_in_needs_no_captcha(start_env):
    page, filled = start_env
    S["logged_in"] = True
    assert start.start_login()["status"] == "logged_in"
    assert filled == []


def test_filling_the_form_has_no_fixed_pauses(monkeypatch):
    page = FakePage()
    monkeypatch.setattr(start, "_creds", lambda: ("9876543210", "pw"))
    monkeypatch.setattr(start, "_wait_text", lambda p, text, timeout=0: True)
    monkeypatch.setattr(start, "_click_text", lambda p, text, timeout=0, exact=False: True)
    start._fill_form(page)
    assert page.waits == []                            # before: 1500 + 800 ms of fixed pauses
    assert page.filled == ["9876543210", "pw"] and page.gotos == [start.VIEWER_URL]
    assert S["form_at"] > 0


def test_public_tab_already_chosen_is_not_clicked():
    page = FakePage()
    clicks = []
    page.on_submit = lambda: clicks.append(1)
    assert start._choose_public(page) is True
    assert clicks == [] and page.locators == []


def test_public_tab_is_clicked_by_its_id_never_by_the_text_public():
    # The page behind the login box lists dozens of "Public" badges; clicking those cost 48 s per login.
    page = FakePage()
    page.public_chosen = False
    clicks = []
    page.on_submit = lambda: clicks.append(1)
    assert start._choose_public(page) is True
    assert clicks == [1] and page.locators == ["#public-tab, label[for='tabPublic']"]


def test_form_is_filled_even_when_the_public_tab_cannot_be_found(monkeypatch):
    page = FakePage()
    page.public_chosen = False

    def blocked():
        raise TimeoutError("intercepted")

    page.on_submit = blocked
    assert start._choose_public(page) is False


# ---------------------------------------------------------------- the map page after login

@pytest.fixture
def map_env(monkeypatch):
    calls = {"n": 0, "found_at": None}

    def map_ready(page):
        calls["n"] += 1
        return calls["found_at"] is not None and calls["n"] >= calls["found_at"]

    monkeypatch.setattr(viewer, "_map_ready", map_ready)
    monkeypatch.setattr(viewer, "_click_text", lambda p, text, timeout=0, exact=False: True)
    return calls


@pytest.mark.parametrize("hint, waited", [(None, viewer.MAP_WAIT_S * 1000), ("locate", 0), ("map", 20000)])
def test_map_search_time_follows_what_worked_last_time(map_env, hint, waited):
    page = FakePage()
    S["map_hint"] = hint
    viewer._open_viewer(page)
    assert page.clock == waited                        # before: always 20000 ms when the map was not found
    assert viewer.MAP_WAIT_S * 1000 < 20000            # default 6 s


def test_map_found_stops_the_search_and_is_remembered(map_env):
    page = FakePage()
    map_env["found_at"] = 4                            # 1 check before navigating, found on the 3rd poll
    viewer._open_viewer(page)
    assert page.clock == 750 and S["map_hint"] == "map"


def test_map_page_reached_by_my_location_needs_no_search(map_env):
    page = FakePage(url="https://tngis.tn.gov.in/apps/gi_viewer/map-viewer/index.html")
    S["map_mode"] = "locate"
    viewer._open_viewer(page)
    assert page.clock == 0 and map_env["n"] == 0


# ---------------------------------------------------------------- FMB and Patta View files

def _file_arrives_at(page, ms):
    page.on_wait = lambda clock: (S["captured"].setdefault("https://tngis.tn.gov.in/doc/x.pdf",
                                                           ("application/pdf", b"x", 0.0))
                                  if S["capturing"] and clock >= ms else None)


@pytest.fixture
def fmb_env(monkeypatch):
    saved = []
    monkeypatch.setattr(fmb, "_click_text", lambda p, text, timeout=0, exact=False: True)
    monkeypatch.setattr(fmb, "_save_view", lambda p, kind: saved.append(dict(S["captured"])) or {"file": "f.pdf"})
    return saved


def test_fmb_is_done_as_soon_as_the_sketch_arrives(fmb_env):
    page = FakePage()
    _file_arrives_at(page, 500)
    out = {}
    fmb._read_fmb(page, out)
    assert out["fmb"] == {"file": "f.pdf"} and fmb_env[0]
    assert page.clock == 500 + 300                     # before: always 4000 ms
    assert S["capturing"] is False


def test_fmb_without_a_file_falls_back_to_a_screenshot_after_6_5_seconds(fmb_env):
    page = FakePage()
    out = {}
    fmb._read_fmb(page, out)
    assert out["fmb"] == {"file": "f.pdf"} and fmb_env == [{}]
    assert page.clock == 6000 + 500
    assert S["capturing"] is False


def test_capture_is_switched_off_even_when_the_step_fails(monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("viewer closed")

    monkeypatch.setattr(fmb, "_click_text", boom)
    with pytest.raises(RuntimeError):
        fmb._read_fmb(FakePage(), {})
    assert S["capturing"] is False


def test_patta_view_file_waits_only_until_it_arrives(monkeypatch):
    page = FakePage()
    monkeypatch.setattr(patta, "_click_text", lambda p, text, timeout=0, exact=False: True)
    monkeypatch.setattr(patta, "_wait_text", lambda p, text, timeout=0: True)
    monkeypatch.setattr(patta, "_visible_table", lambda p: [["Owner", "X"]])
    monkeypatch.setattr(patta, "_panel_text", lambda p, *a: "Land Details")
    monkeypatch.setattr(patta, "_save_view", lambda p, kind: {"file": "p.pdf"})
    tabs = 800 + 1200 + 1500                           # Ownership / Land Details tabs (unchanged)
    _file_arrives_at(page, tabs + 250)
    out = {}
    patta._read_patta(page, out)
    assert out["patta_view"] == {"file": "p.pdf"} and out["owners"] == [["Owner", "X"]]
    assert page.clock == tabs + 250 + 300              # before: tabs + 2500 ms
    assert S["capturing"] is False


def test_wait_for_capture_gives_up_at_its_limit():
    page = FakePage()
    assert capture.wait_for_capture(page, 1000) is False
    assert page.clock == 1000


# ---------------------------------------------------------------- warm-up, kept login, keep-alive

@pytest.fixture
def warm_env(monkeypatch):
    page = FakePage()
    log = {"filled": 0}
    monkeypatch.setattr(warm, "warm_up_wanted", lambda: True)
    monkeypatch.setattr(warm, "_ensure_browser", lambda: page)
    monkeypatch.setattr(warm, "PROFILE_DIR", "/tmp/profile")
    monkeypatch.setattr(warm, "_fill_form", lambda p: log.update(filled=log["filled"] + 1))
    return page, log, monkeypatch


def test_warm_up_uses_a_kept_login_without_a_captcha(warm_env):
    page, log, mp = warm_env
    mp.setattr(warm, "_restore", lambda p: True)
    assert warm.warm_up() == {"status": "logged_in"}
    assert S["logged_in"] and log["filled"] == 0


def test_warm_up_prepares_the_form_when_there_is_no_kept_login(warm_env):
    page, log, mp = warm_env
    mp.setattr(warm, "_restore", lambda p: False)
    assert warm.warm_up() == {"status": "form_ready"}
    assert not S["logged_in"] and log["filled"] == 1


def test_warm_up_without_a_kept_profile_goes_straight_to_the_form(warm_env):
    page, log, mp = warm_env
    mp.setattr(warm, "PROFILE_DIR", "")
    mp.setattr(warm, "_restore", lambda p: pytest.fail("no profile: nothing to restore"))
    assert warm.warm_up() == {"status": "form_ready"}


def test_warm_up_failure_is_not_raised(warm_env):
    page, log, mp = warm_env

    def down(p):
        raise RuntimeError("site down")

    mp.setattr(warm, "_restore", lambda p: False)
    mp.setattr(warm, "_fill_form", down)
    assert warm.warm_up() == {"status": "failed"}


def test_kept_login_is_recognised_by_the_logout_link_within_4_seconds():
    page = FakePage(states=[GONE, GONE, OUT])
    assert warm._restore(page) is True
    assert page.gotos == [warm.MAP_URL] and page.clock == 750


def test_kept_login_that_shows_the_login_form_is_not_used():
    page = FakePage(states=[GONE, FORM])
    assert warm._restore(page) is False and page.clock == 500


def test_kept_login_check_gives_up_after_4_seconds():
    page = FakePage(states=[GONE])
    assert warm._restore(page) is False and page.clock == 4000


@pytest.fixture
def alive_env(monkeypatch):
    page = FakePage()
    monkeypatch.setattr(warm, "KEEPALIVE_MIN", 10)
    monkeypatch.setattr(warm, "_session_lost", lambda p: False)
    S.update(logged_in=True, page=page)
    return page, monkeypatch


def test_keep_alive_touches_an_idle_login(alive_env):
    page, _ = alive_env
    S["last_used"] = time.time() - 601
    warm.keep_alive()
    assert len(page.evals) == 1 and "fetch(" in page.evals[0]
    assert time.time() - S["last_used"] < 5 and S["logged_in"]


def test_keep_alive_leaves_a_recently_used_login_alone(alive_env):
    page, _ = alive_env
    S["last_used"] = time.time() - 60
    warm.keep_alive()
    assert page.evals == []


def test_keep_alive_notices_an_ended_login(alive_env):
    page, mp = alive_env
    mp.setattr(warm, "_session_lost", lambda p: True)
    S["last_used"] = 0.0
    warm.keep_alive()
    assert S["logged_in"] is False


def test_keep_alive_off_or_logged_out_does_nothing(alive_env):
    page, mp = alive_env
    S["last_used"] = 0.0
    mp.setattr(warm, "KEEPALIVE_MIN", 0)
    warm.keep_alive()
    mp.setattr(warm, "KEEPALIVE_MIN", 10)
    S["logged_in"] = False
    warm.keep_alive()
    assert page.evals == []


# ---------------------------------------------------------------- lookup

def test_lookup_asks_for_the_captcha_when_the_patta_needs_a_login(monkeypatch):
    page = FakePage()
    S["logged_in"] = True
    for name, fn in {
        "_ensure_browser": lambda: page,
        "_set_location": lambda p, lat, lon: None,
        "_open_viewer": lambda p: None,
        "_session_lost": lambda p: False,
        "_close_popups": lambda p: None,
        "_open_parcel": lambda p, lat, lon: "Land Parcel Information Survey 12",
        "_parse_info": lambda text: {"survey": "12"},
        "_read_patta": lambda p, out: out.update(patta_error="not found"),
        "_login_form_open": lambda p: True,
        "_read_fmb": lambda p, out: pytest.fail("should stop before the FMB"),
    }.items():
        monkeypatch.setattr(lookup_mod, name, fn)
    r = lookup_mod.lookup({"survey_no": "12", "lat": 10.0, "lon": 80.0})
    assert r["status"] == "need_login" and S["logged_in"] is False


def test_lookup_logs_each_step_time(capsys):
    lap = lookup_mod._laps(time.time())
    lap("parcel")
    lap("patta")
    out = capsys.readouterr().out
    assert "[tngis] parcel:" in out and "[tngis] patta:" in out and "total" in out


# ---------------------------------------------------------------- "New captcha"

newcap = importlib.import_module("services.tngis_service.login.new_captcha")


@pytest.fixture
def newcap_env(monkeypatch):
    page = FakePage()
    filled = []
    monkeypatch.setattr(newcap, "_ensure_browser", lambda: page)
    monkeypatch.setattr(newcap, "_captcha_image", lambda p: "data:image/png;base64,fresh")
    monkeypatch.setattr(newcap, "_fill_form", lambda p: filled.append(p))
    return page, filled


def test_new_captcha_clicks_the_public_refresh_button(newcap_env):
    page, filled = newcap_env
    assert newcap.new_captcha() == {"status": "captcha", "captcha_image_base64": "data:image/png;base64,fresh"}
    assert page.locators == ["#publicRefreshCaptcha"] and filled == []
    assert page.clock == 400


def test_new_captcha_reloads_the_form_when_it_has_gone(newcap_env):
    # Seen live: after ~10 idle minutes the page was blank and "New captcha" failed with "no captcha box".
    page, filled = newcap_env
    page.captcha_visible = False
    assert newcap.new_captcha()["captcha_image_base64"] == "data:image/png;base64,fresh"
    assert filled == [page] and page.locators == []
