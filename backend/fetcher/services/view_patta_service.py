import base64
import html
import os
import re

from playwright.sync_api import TimeoutError as PlaywrightTimeoutError

from core.errors import FetchError
from services.html_table import parse_html_table
from services import eservices_shared

ESERVICES_URL = eservices_shared.ESERVICES_URL
VIEW_PATTA_LINK_TEXT = "View Patta / Chitta / FMB - ("

REQUIRED_FIELDS = ["district", "taluk", "village"]
OTP_OK_RE = re.compile(r"verified|success|has been sent|otp sent|generated", re.I)
SURVEY_INPUT = "#surveyNo"
SUBDIV_SELECT = "#subdivNo"

DOWNLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "downloads", "view_patta")
os.makedirs(DOWNLOAD_DIR, exist_ok=True)

# Generic phrases: the portal's exact "no record" wording has not been captured yet.
NO_RESULT_MARKERS = ["no record", "not found", "invalid patta", "please enter valid", "does not exist"]
# The certificate's disclaimer footer is its own small table that also quotes the patta number.
NOTE_TABLE_MARKERS = ["குறிப்பு", "barcode"]

send_otp = eservices_shared.request_otp


def get_hierarchy() -> dict:
    return eservices_shared.get_hierarchy()


def get_villages(district: str, taluk: str) -> list[dict]:
    return eservices_shared.get_villages(VIEW_PATTA_LINK_TEXT, district, taluk)


def _capture_result_asset(captured: dict, response) -> None:
    """Keep the largest PDF or image response: the record may arrive as an asset rather than page text."""
    try:
        ctype = response.headers.get("content-type", "").lower()
        if response.status != 200 or not (ctype.startswith("application/pdf") or ctype.startswith("image/")):
            return
        body = response.body()
        existing = captured.get("body")
        if existing is None or len(body) > len(existing):
            captured["body"] = body
            captured["content_type"] = ctype
            captured["url"] = response.url
    except Exception:
        pass


def _choose_survey_mode(page) -> None:
    """Tick the 'Survey number' radio (#viewOpt): by its value, else the second radio."""
    radios = page.locator("input[name='viewOpt'], #viewOpt")
    n = radios.count()
    for i in range(n):
        value = (radios.nth(i).get_attribute("value") or "").strip().lower()
        if value.startswith("s") or "sur" in value:
            radios.nth(i).check()
            return
    if n >= 2:
        radios.nth(1).check()
        return
    raise FetchError("The 'Survey Number' option is missing from the eservices.tn.gov.in View Patta form.", 502)


def fill_place(page, payload: dict) -> None:
    """District, taluk and village on an eservices form, with a clear error when one is not listed."""
    try:
        eservices_shared.fill_location(page, payload)
    except PlaywrightTimeoutError:
        raise FetchError(f"eservices.tn.gov.in has no dropdown option matching district '{payload.get('district')}', "
                         f"taluk '{payload.get('taluk')}' or village '{payload.get('village')}'. "
                         f"Check the spelling on the portal.", 400)


def start_search(state: dict, payload: dict) -> dict:
    search_by = (payload.get("search_by") or "patta").strip().lower()
    if search_by not in ("patta", "survey"):
        raise FetchError("search_by must be 'patta' or 'survey'", 400)
    key_field = "patta_no" if search_by == "patta" else "survey_no"
    if not all(payload.get(f) for f in REQUIRED_FIELDS) or not payload.get(key_field):
        raise FetchError(f"district, taluk, village and {key_field} are all required", 400)

    print(f"[view-patta] start_search: district={payload['district']!r} taluk={payload['taluk']!r} "
          f"village={payload['village']!r} search_by={search_by} {key_field}={payload[key_field]!r}")
    captured: dict = {}
    state.update(patta_no=payload.get("patta_no", ""), match_key=payload[key_field], captured=captured)

    try:
        page = eservices_shared.open_eservices_form(state, VIEW_PATTA_LINK_TEXT, "view-patta",
                                                    lambda r: _capture_result_asset(captured, r))
        fill_place(page, payload)

        if search_by == "survey":
            _choose_survey_mode(page)
        else:
            page.locator("#viewOpt").first.check()
        page.locator("#landtype").first.check()

        if search_by == "survey":
            try:
                page.locator(SURVEY_INPUT).wait_for(state="visible", timeout=10000)
            except PlaywrightTimeoutError:
                raise FetchError("The survey number field did not appear on the eservices.tn.gov.in "
                                 "View Patta form.", 502)
            state["dialogs"].clear()                  # only messages from this form fill count
            eservices_shared.fill_survey_and_subdivision(
                page, payload["survey_no"], payload.get("sub_division", ""), state["dialogs"],
                survey_sel=SURVEY_INPUT, subdiv_sel=SUBDIV_SELECT)
        else:
            page.locator("#pattaNo").fill(payload["patta_no"])
        if not payload.get("mobile_no"):
            print("[view-patta] form filled - waiting for the mobile number")
            return {"status": "filled"}
        print("[view-patta] requesting OTP")
        state["otp_note"] = eservices_shared.send_otp(page, payload["mobile_no"], state["dialogs"])
    except FetchError:
        raise
    except Exception as e:
        print(f"[view-patta] failed while filling form: {e}")
        path = eservices_shared.save_debug([state["page"]] if state.get("page") else [], "patta_fill_failed")
        raise FetchError(f"eservices.tn.gov.in: could not fill the View Patta form: {e} (debug: {path})", 500)

    print("[view-patta] OTP requested - waiting for the user to submit it")
    return {"status": "otp_sent", **(state.get("otp_note") or {})}


def _find_result_table(page, patta_no: str, raw_text_len: int) -> str | None:
    """The largest table holding the patta number that is neither the disclaimer footer nor the page wrapper."""
    if not patta_no.strip():
        return None
    try:
        candidates = page.locator("table").filter(has_text=re.compile(re.escape(patta_no.strip())))
        best_html, best_len = None, -1
        for i in range(candidates.count()):
            table = candidates.nth(i)
            text = table.inner_text()
            lowered = text.lower()
            if any(marker.lower() in lowered for marker in NOTE_TABLE_MARKERS):
                continue
            if raw_text_len and len(text) > raw_text_len * 0.85:
                continue
            table_html = table.inner_html()
            if len(table_html) > best_len:
                best_html, best_len = table_html, len(table_html)
        return best_html
    except Exception as e:
        print(f"[view-patta] could not inspect result tables: {e}")
        return None


def _generate_result_pdf(pw, table_html: str | None, raw_text: str, screenshot_path: str | None, pdf_path: str) -> None:
    sections = []
    if screenshot_path and os.path.exists(screenshot_path):
        with open(screenshot_path, "rb") as f:
            b64 = base64.b64encode(f.read()).decode("ascii")
        sections.append(f'<h2>Result Page (screenshot)</h2><img src="data:image/png;base64,{b64}" />')
    if table_html:
        sections.append(f"<h2>Structured Summary</h2><table>{table_html}</table>")
    sections.append(f"<h2>Full Record Text</h2><pre>{html.escape(raw_text)}</pre>")   # portal text is not trusted HTML

    doc_html = f"""
    <html><head><meta charset="utf-8">
    <style>
      body {{ font-family: Arial, sans-serif; font-size: 11px; }}
      h1 {{ font-size: 16px; }}
      h2 {{ font-size: 13px; margin-top: 16px; }}
      pre {{ white-space: pre-wrap; word-break: break-word; }}
      img {{ max-width: 100%; }}
      table {{ border-collapse: collapse; width: 100%; font-size: 10px; }}
      th, td {{ border: 1px solid #333; padding: 4px; text-align: left; }}
    </style></head>
    <body>
      <h1>Patta / Chitta Record</h1>
      {''.join(sections)}
    </body></html>
    """
    pdf_browser = pw.chromium.launch(headless=True)
    try:
        pdf_page = pdf_browser.new_page()
        pdf_page.set_content(doc_html)
        pdf_page.pdf(
            path=pdf_path,
            format="A4",
            print_background=True,
            margin={"top": "10mm", "bottom": "10mm", "left": "10mm", "right": "10mm"},
        )
    finally:
        pdf_browser.close()


def _wait_for_result(page, dialogs: list) -> tuple[str, int]:
    """Press Submit and return (page text, dialog count before Submit) once the result has rendered."""
    seen = len(dialogs)
    before = len(page.locator("body").inner_text())
    submit = page.get_by_role("button", name=re.compile(r"^\s*Submit\s*$", re.I)).first
    if not submit.count():
        submit = page.locator("input[type=submit][value*='Submit' i], input[type=button][value*='Submit' i]").first
    submit.wait_for(state="visible", timeout=10000)
    submit.click()
    print("[view-patta] Submit clicked - waiting for the result")
    try:
        page.wait_for_load_state("networkidle", timeout=20000)
    except PlaywrightTimeoutError:
        pass
    raw_text = page.locator("body").inner_text()
    for _ in range(16):
        if len(raw_text) > before + 100 or len(dialogs) > seen:
            break
        page.wait_for_timeout(500)
        raw_text = page.locator("body").inner_text()
    print(f"[view-patta] result page text length: {len(raw_text)} chars")
    return raw_text, seen


def _save_result(state: dict, sid: str, page, table_html: str | None, raw_text: str) -> bool:
    """Save the record as a PDF (the captured one, else one built from the page); True when saved."""
    captured = state.get("captured", {})
    screenshot_path = os.path.join(DOWNLOAD_DIR, f"{sid}.png")
    try:
        page.screenshot(path=screenshot_path, full_page=True)
    except Exception as e:
        screenshot_path = None
        print(f"[view-patta] could not capture screenshot: {e}")
    pdf_path = download_path(sid)
    try:
        if captured.get("body") and captured.get("content_type", "").startswith("application/pdf"):
            with open(pdf_path, "wb") as f:
                f.write(captured["body"])
        else:
            _generate_result_pdf(state["playwright"], table_html, raw_text, screenshot_path, pdf_path)
        print(f"[view-patta] result PDF saved to {pdf_path}")
        return True
    except Exception as e:
        print(f"[view-patta] could not generate result PDF: {e}")
        return False


def submit_otp(state: dict, sid: str, otp_text: str) -> dict:
    page = state["page"]
    dialogs = state.setdefault("dialogs", [])
    try:
        print("[view-patta] submitting OTP")
        reply = eservices_shared.confirm_otp(page, otp_text, dialogs)
        if reply:
            print(f"[view-patta] OTP reply: {reply!r}")
        if reply and not OTP_OK_RE.search(reply):
            return {"status": "failed", "message": f"eservices.tn.gov.in says: {reply}"}

        # The portal asks for Submit to be pressed after the OTP is confirmed.
        raw_text, seen = _wait_for_result(page, dialogs)
        after = [m for m in dialogs[seen:] if m and m.strip() and not OTP_OK_RE.search(m)]
        if after:
            print(f"[view-patta] portal raised a dialog after Submit: {after[-1]!r}")
            return {"status": "failed", "message": f"eservices.tn.gov.in says: {after[-1]}"}

        lowered = raw_text.lower()
        if len(raw_text.strip()) < 20 or any(marker in lowered for marker in NO_RESULT_MARKERS):
            return {
                "status": "failed",
                "message": ("eservices.tn.gov.in returned no Patta / Chitta record for this search. "
                            "The OTP may be wrong, or no record exists for these details."),
            }

        table_html = _find_result_table(page, state.get("match_key") or state.get("patta_no", ""), len(raw_text))
        print(f"[view-patta] structured result table found: {bool(table_html)}")
        pdf_available = _save_result(state, sid, page, table_html, raw_text)
        parsed_fields, parsed_rows = parse_html_table(table_html) if table_html else ({}, [])
        return {
            "status": "success",
            "raw_text": raw_text,
            "table_html": table_html,
            "fields": parsed_fields,
            "rows": parsed_rows,
            "pdf_available": pdf_available,
        }
    except FetchError:
        raise
    except Exception as e:
        print(f"[view-patta] failed while submitting OTP: {e}")
        raise FetchError(f"eservices.tn.gov.in: could not submit the OTP: {e}", 500)


def download_path(sid: str) -> str:
    return os.path.join(DOWNLOAD_DIR, f"{sid}.pdf")
