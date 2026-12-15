"""Patta, FMB, ULPIN and guideline value from the TNGIS "Tamil Nilam - GI Viewer" (tngis.tn.gov.in).

Uses the person's own GI Viewer account (mobile, password and a captcha they type). The viewer is driven the
way a person uses it, by clicking and reading what it shows; its encrypted API is not called directly. One
login stays open in its own browser thread for as long as TNGIS keeps the session.

For a plot: centre the map on its centroid and click it ("Land Parcel Information"), then open Patta, FMB,
G-Value and N-Facility. A step that fails saves a debug screenshot in fetcher/debug/ and names the step.
"""
from .config import DOWNLOAD_DIR, MAP_URL, VIEWER_URL
from .state import EXEC, LOCK, S

from .browser.capture import _capture
from .browser.click_text import _click_text
from .browser.close import _close
from .browser.creds import _creds
from .browser.debug import _debug
from .browser.ensure_browser import _MAP_HOOK, _ensure_browser
from .browser.wait_text import _wait_text

from .facilities.facility_rows import _FAC_ROW, _facility_rows
from .facilities.js import _FAC_LABELS_JS, _FAC_TEXT_JS
from .facilities.known_facilities import KNOWN_FACILITIES
from .facilities.read_facilities import _read_facilities

from .files.file_path import file_path
from .files.logout import logout
from .files.save_view import _save_view
from .files.status import status
from .files.status_info import _status

from .login.captcha_image import _captcha_image
from .login.js import _LOGGED_IN_JS
from .login.login_form_open import _login_form_open
from .login.new_captcha import new_captcha
from .login.safe_captcha import _safe_captcha
from .login.session_lost import _session_lost
from .login.start_login import start_login
from .login.submit_login import _SUBMIT_JS, submit_login
from .login.visible_message import _visible_message
from .login.warm_up import keep_alive, warm_up, warm_up_wanted

from .parse.panel_text import _panel_text
from .parse.parse_info import _parse_info
from .parse.visible_lines import _visible_lines
from .parse.visible_table import _visible_table

from .plot_lookup.lookup import lookup
from .plot_lookup.open_parcel import _CENTRE_JS

from .viewer.close_popups import _close_popups
from .viewer.map_ready import _FIND_MAP_JS, _map_ready
from .viewer.my_location import _MAP_BOX_JS, _via_my_location
from .viewer.open_viewer import _open_viewer

__all__ = [
    "DOWNLOAD_DIR", "MAP_URL", "VIEWER_URL", "EXEC", "LOCK", "S",
    "_capture", "_click_text", "_close", "_creds", "_debug", "_MAP_HOOK", "_ensure_browser", "_wait_text",
    "_FAC_ROW", "_facility_rows", "_FAC_LABELS_JS", "_FAC_TEXT_JS", "KNOWN_FACILITIES", "_read_facilities",
    "file_path", "logout", "_save_view", "status", "_status",
    "_captcha_image", "_LOGGED_IN_JS", "_login_form_open", "new_captcha", "_safe_captcha", "_session_lost",
    "start_login", "_SUBMIT_JS", "submit_login", "_visible_message", "keep_alive", "warm_up", "warm_up_wanted",
    "_panel_text", "_parse_info", "_visible_lines", "_visible_table",
    "lookup", "_CENTRE_JS",
    "_close_popups", "_FIND_MAP_JS", "_map_ready", "_MAP_BOX_JS", "_via_my_location", "_open_viewer",
]
