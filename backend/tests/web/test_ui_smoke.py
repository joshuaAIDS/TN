"""Browser smoke tests of the built React app (frontend/dist) served by server.py, with the mock document fetcher."""
import re
import threading
from http.server import ThreadingHTTPServer

import _targets
import pytest
from playwright.sync_api import Page, expect, sync_playwright

pytestmark = pytest.mark.web

DIST = _targets.REPO.parent / "frontend" / "dist" / "index.html"
EXTERNAL = ("**/tile.openstreetmap.org/**", "**/*arcgisonline.com/**", "**/*opentopomap.org/**",
            "**/fonts.openmaptiles.org/**")


def _serve(handler) -> ThreadingHTTPServer:
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


@pytest.fixture(scope="module")
def site():
    if not DIST.exists():
        pytest.skip("frontend/dist is not built (npm run build in frontend/)")
    fetcher = _serve(_targets.load_mock_fetcher().H)
    bridge = _targets.load("bridge")
    previous = bridge.FETCHER_URL
    bridge.FETCHER_URL = f"http://127.0.0.1:{fetcher.server_address[1]}"
    app = _serve(_targets.load("map_app").H)
    yield f"http://127.0.0.1:{app.server_address[1]}"
    app.shutdown()
    fetcher.shutdown()
    bridge.FETCHER_URL = previous


@pytest.fixture(scope="module")
def page(site):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        ctx = browser.new_context(viewport={"width": 1400, "height": 900})
        for pattern in EXTERNAL:
            ctx.route(pattern, lambda r: r.abort())
        pg = ctx.new_page()
        pg.errors = []
        pg.on("pageerror", lambda e: pg.errors.append(str(e)))
        pg.goto(site + "/")
        pg.wait_for_selector("#homeCover", timeout=30000)        # the home page, with the coverage from /api/meta
        pg.click("#homeStart")
        pg.wait_for_selector("#map canvas.maplibregl-canvas", timeout=30000)
        yield pg
        browser.close()


def find_plot(page: Page, village: str, pick: str, survey: str) -> None:
    page.fill("#qVillage", village)
    page.locator("#vList > *", has_text=pick).first.click(timeout=15000)
    page.fill("#qSurvey", survey)
    page.click("#searchForm button[type=submit]")
    page.wait_for_selector("#info", state="visible", timeout=30000)


def test_app_loads_with_meta_and_map(page):
    expect(page.locator("#dTag")).to_have_text(re.compile(r"demo · \S", re.I), timeout=15000)      # meta has loaded
    assert page.locator("#dSel option").count() > 1
    assert page.errors == []


def test_find_plot_by_village_and_survey(page):
    find_plot(page, "Vilathu", "Vilathuppatti", "369")
    info = page.locator("#info")
    expect(info).to_contain_text("369")
    expect(info).to_contain_text("Vilathuppatti")
    expect(info).to_contain_text("Pudukkottai")
    assert page.errors == []


def test_ec_dialog_prefills_the_survey_number(page):
    page.click("#actEC")
    page.wait_for_selector("#docModal", state="visible")
    page.wait_for_function("document.querySelectorAll('#eZ option').length > 0", timeout=15000)
    assert page.input_value("#eSv") == "369"
    page.click("#docClose")
    page.wait_for_selector("#docModal", state="detached")
    assert page.errors == []
