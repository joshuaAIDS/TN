"""Playwright start-up for a search session."""
from typing import Callable

from playwright.sync_api import Browser, Page, Playwright, sync_playwright

from core.errors import FetchError


def open_session_browser(state: dict, launch: Callable[[Playwright], Browser], **context_options) -> Page:
    """Start Playwright, a browser, a context and a page, storing each in `state` as soon as it exists."""
    # Storing each object immediately lets session_store.close_session release a half-started browser.
    try:
        state["playwright"] = sync_playwright().start()
        state["browser"] = launch(state["playwright"])
        state["context"] = state["browser"].new_context(**context_options)
        state["page"] = state["context"].new_page()
    except Exception as e:
        raise FetchError(f"Could not start the browser: {e}", 500)
    return state["page"]
