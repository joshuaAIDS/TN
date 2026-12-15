"""TNGIS start-up pieces: settings from .env, the kept browser profile, closing, and the fetcher start-up hook."""
import asyncio
import importlib
import os
from concurrent.futures import ThreadPoolExecutor

import _targets  # noqa: F401  (puts the fetcher on sys.path)
import pytest

from services.tngis_service.state import S

config = importlib.import_module("services.tngis_service.config")
eb = importlib.import_module("services.tngis_service.browser.ensure_browser")
close_mod = importlib.import_module("services.tngis_service.browser.close")


@pytest.fixture(autouse=True)
def clean_state():
    saved = dict(S)
    S.update(pw=None, browser=None, context=None, page=None, logged_in=False, map_hint=None, captured={})
    yield
    S.clear()
    S.update(saved)


# ---------------------------------------------------------------- settings

def _config_with(env: dict):
    """Reload the TNGIS settings with `env` set, then put the real ones back."""
    keys = ["TNGIS_PROFILE_DIR", "TNGIS_WARMUP", "TNGIS_KEEPALIVE_MIN", "TNGIS_MAP_WAIT_S", "TNGIS_FORM_FRESH_S"]
    old = {k: os.environ.get(k) for k in keys}
    try:
        for k in keys:
            os.environ.pop(k, None)
        os.environ.update(env)
        m = importlib.reload(config)
        return {k: getattr(m, k) for k in ("PROFILE_DIR", "WARMUP", "KEEPALIVE_MIN", "MAP_WAIT_S", "FORM_FRESH_S")}
    finally:
        for k, v in old.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        importlib.reload(config)


def test_default_settings():
    c = _config_with({})
    assert c["PROFILE_DIR"].endswith("tngis_profile") and c["WARMUP"] is True
    assert (c["KEEPALIVE_MIN"], c["MAP_WAIT_S"], c["FORM_FRESH_S"]) == (10, 6, 600)


def test_blank_profile_setting_means_the_default_folder():
    # .env.example ships "TNGIS_PROFILE_DIR=" (blank): that must not switch the kept profile off
    assert _config_with({"TNGIS_PROFILE_DIR": ""})["PROFILE_DIR"].endswith("tngis_profile")


@pytest.mark.parametrize("off", ["off", "none", "false", "0", "OFF"])
def test_profile_can_be_switched_off(off):
    assert _config_with({"TNGIS_PROFILE_DIR": off})["PROFILE_DIR"] == ""


def test_custom_profile_folder_and_numbers():
    c = _config_with({"TNGIS_PROFILE_DIR": "D:/tngis", "TNGIS_KEEPALIVE_MIN": "0", "TNGIS_MAP_WAIT_S": "2.5",
                      "TNGIS_WARMUP": "no"})
    assert (c["PROFILE_DIR"], c["KEEPALIVE_MIN"], c["MAP_WAIT_S"], c["WARMUP"]) == ("D:/tngis", 0, 2.5, False)


def test_bad_numbers_fall_back_to_the_defaults():
    c = _config_with({"TNGIS_KEEPALIVE_MIN": "ten", "TNGIS_MAP_WAIT_S": ""})
    assert (c["KEEPALIVE_MIN"], c["MAP_WAIT_S"]) == (10, 6)


def test_profile_folder_is_git_ignored_and_outside_the_swept_downloads():
    from core import session_store

    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    ignore = open(os.path.join(root, ".gitignore"), encoding="utf-8").read()
    assert "backend/fetcher/tngis_profile/" in ignore
    default = _config_with({})["PROFILE_DIR"]
    assert not os.path.abspath(default).startswith(os.path.abspath(session_store.DOWNLOADS_DIR))


# ---------------------------------------------------------------- starting the browser

class FakePage:
    def __init__(self, alive=True):
        self.alive, self.handlers = alive, {}

    def title(self):
        if not self.alive:
            raise RuntimeError("closed")
        return "GI Viewer"

    def on(self, event, fn):
        self.handlers[event] = fn

    def close(self):
        pass


class FakeContext:
    def __init__(self, pages=()):
        self.pages, self.handlers, self.scripts, self.closed = list(pages), {}, [], False

    def on(self, event, fn):
        self.handlers[event] = fn

    def add_init_script(self, s):
        self.scripts.append(s)

    def new_page(self):
        p = FakePage()
        self.pages.append(p)
        return p

    def close(self):
        self.closed = True


class FakeBrowser:
    def __init__(self):
        self.contexts = []

    def new_context(self, **kw):
        ctx = FakeContext()
        ctx.kw = kw
        self.contexts.append(ctx)
        return ctx

    def close(self):
        pass


@pytest.fixture
def pw(monkeypatch, tmp_path):
    class Chromium:
        def __init__(self):
            self.calls, self.fail = [], False

        def launch_persistent_context(self, folder, **kw):
            self.calls.append((folder, kw))
            if self.fail:
                raise RuntimeError("profile is locked\nmore")
            return FakeContext(pages=[FakePage()])

    class PW:
        def __init__(self):
            self.chromium, self.stopped = Chromium(), False

        def stop(self):
            self.stopped = True

    inst = PW()
    browser = FakeBrowser()
    monkeypatch.setattr(eb, "sync_playwright", lambda: type("SP", (), {"start": lambda self: inst})())
    monkeypatch.setattr(eb.eservices_shared, "launch_browser", lambda p, headless: browser)
    monkeypatch.setattr(eb, "PROFILE_DIR", str(tmp_path / "profile"))
    monkeypatch.setattr(eb, "CHANNEL", "chrome")
    return inst, browser, tmp_path


def test_kept_profile_is_used_and_its_open_tab_reused(pw):
    inst, browser, tmp = pw
    page = eb._ensure_browser()
    ctx = S["context"]
    assert S["browser"] is None and browser.contexts == []           # no separate browser: the profile is the browser
    assert page is ctx.pages[0] and len(ctx.pages) == 1
    folder, kw = inst.chromium.calls[0]
    assert folder == str(tmp / "profile") and os.path.isdir(folder)
    assert kw["channel"] == "chrome" and kw["permissions"] == ["geolocation"] and kw["viewport"]["width"] == 1440
    assert "response" in ctx.handlers and ctx.scripts == [eb._MAP_HOOK] and "dialog" in page.handlers


def test_installed_chrome_failing_tries_bundled_chromium_on_the_profile(pw):
    inst, browser, _ = pw
    calls = inst.chromium.calls
    orig = inst.chromium.launch_persistent_context

    def chrome_missing(folder, **kw):
        if kw.get("channel"):
            calls.append((folder, kw))
            raise RuntimeError("chrome not installed")
        return orig(folder, **kw)

    inst.chromium.launch_persistent_context = chrome_missing
    eb._ensure_browser()
    assert [c[1].get("channel") for c in calls] == ["chrome", None] and browser.contexts == []


def test_locked_profile_falls_back_to_a_fresh_browser(pw):
    inst, browser, _ = pw
    inst.chromium.fail = True
    page = eb._ensure_browser()
    assert len(inst.chromium.calls) == 2                             # installed Chrome, then bundled Chromium
    assert S["browser"] is browser and S["context"] is browser.contexts[0]
    assert browser.contexts[0].kw["geolocation"] == {"latitude": 11.1, "longitude": 78.6}
    assert page is browser.contexts[0].pages[0]


def test_profile_off_starts_a_fresh_browser(pw, monkeypatch):
    inst, browser, _ = pw
    monkeypatch.setattr(eb, "PROFILE_DIR", "")
    eb._ensure_browser()
    assert inst.chromium.calls == [] and S["browser"] is browser


def test_a_live_page_is_reused_and_a_dead_one_replaced(pw):
    inst, browser, _ = pw
    first = eb._ensure_browser()
    assert eb._ensure_browser() is first and len(inst.chromium.calls) == 1
    first.alive = False
    second = eb._ensure_browser()
    assert second is not first and len(inst.chromium.calls) == 2


def test_close_keeps_how_the_plot_was_reached():
    ctx = FakeContext()
    S.update(context=ctx, page=FakePage(), logged_in=True, map_hint="locate", map_mode="locate", capturing=True,
             form_at=5.0)
    close_mod._close()
    assert ctx.closed and S["page"] is None and S["context"] is None
    assert S["logged_in"] is False and S["map_mode"] is None and S["capturing"] is False and S["form_at"] == 0.0
    assert S["map_hint"] == "locate"


# ---------------------------------------------------------------- fetcher start-up

def test_startup_does_nothing_when_warm_up_is_not_wanted(monkeypatch):
    import main
    from services import tngis_service as T

    monkeypatch.setattr(T, "warm_up_wanted", lambda: False)
    monkeypatch.setattr(T, "warm_up", lambda: pytest.fail("must not warm up"))
    asyncio.run(main._tngis_ready())


def test_startup_warms_up_on_the_tngis_thread_and_starts_the_keep_alive(monkeypatch):
    import main
    from services import tngis_service as T

    ran = []
    ex = ThreadPoolExecutor(max_workers=1)
    monkeypatch.setattr(T, "EXEC", ex)
    monkeypatch.setattr(T, "warm_up_wanted", lambda: True)
    monkeypatch.setattr(T, "warm_up", lambda: ran.append("warm_up"))

    async def go():
        before = asyncio.all_tasks()
        await main._tngis_ready()
        await asyncio.sleep(0.2)
        new = asyncio.all_tasks() - before - {asyncio.current_task()}
        assert any("_keep_alive" in repr(t.get_coro()) for t in new)
        for t in new:
            t.cancel()

    asyncio.run(go())
    ex.shutdown(wait=True)
    assert ran == ["warm_up"]
