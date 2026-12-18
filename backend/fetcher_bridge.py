"""Forwards /api/docs/<kind>/<endpoint> from the map server to the document fetcher (FETCHER_URL).

The browser never calls the fetcher directly. Only the endpoints listed in ALLOWED, plus the id-checked
download and result paths, are forwarded; everything else is rejected.
"""
import http.client
import json
import os
import re
import urllib.error
import urllib.request

FETCHER_URL = os.environ.get("FETCHER_URL", "http://localhost:8001").rstrip("/")
PREFIX = {"ec": "/api/ec", "patta": "/api/view-patta", "fmb": "/api/fmb", "report": "/api/report", "upload": "/api/upload",
          "areg": "/api/a-register", "tslr": "/api/tslr", "waqf": "/api/waqf", "hrce": "/api/hrce",
          "tngis": "/api/tngis", "guideline": "/api/guideline", "ecourts": "/api/ecourts", "ap": "/api/ap"}
ALLOWED = {
    "report": {("POST", "summary")},
    "upload": {("POST", "file")},
    "ec": {("GET", "hierarchy"), ("GET", "villages"), ("GET", "document-sros"), ("GET", "find-village"),
           ("POST", "start-search"), ("POST", "submit-captcha")},
    "fmb": {("GET", "hierarchy"), ("GET", "villages"),
            ("POST", "start-search"), ("POST", "send-otp"), ("POST", "submit-otp")},
    "patta": {("GET", "hierarchy"), ("GET", "villages"), ("GET", "subdivisions"),
              ("POST", "start-search"), ("POST", "send-otp"), ("POST", "submit-otp")},
    "areg": {("POST", "start-search"), ("POST", "send-otp"), ("POST", "submit-otp")},
    "tslr": {("POST", "start-search"), ("POST", "choose"), ("POST", "send-otp"), ("POST", "submit-otp")},
    "waqf": {("POST", "start"), ("POST", "captcha"), ("POST", "search")},
    "hrce": {("POST", "start"), ("POST", "captcha"), ("POST", "send-otp"), ("POST", "submit-otp")},
    "tngis": {("GET", "status"), ("POST", "login"), ("POST", "captcha"), ("POST", "submit-login"),
              ("POST", "lookup"), ("POST", "logout")},
    "guideline": {("POST", "lookup"), ("GET", "rates")},
    "ecourts": {("POST", "start"), ("POST", "captcha"), ("POST", "search"), ("POST", "close")},
    "ap": {("GET", "links"), ("GET", "sros"), ("POST", "ec-start"), ("POST", "ec-submit"), ("POST", "temple")},
}
SID_RE = re.compile(r"^[0-9a-fA-F-]{8,64}$")
FILE_RE = re.compile(r"^[\w.()\-]{1,200}\.pdf$")
TNGIS_FILE_RE = re.compile(r"[\w.\-]{1,80}")
NETWORK_ERRORS = (OSError, ValueError, http.client.HTTPException)
TIMEOUT_S = int(os.environ.get("FETCHER_TIMEOUT", "150"))  # a portal search can take over a minute
STATUS_TIMEOUT_S = 4


def status() -> dict:
    try:
        with urllib.request.urlopen(f"{FETCHER_URL}{PREFIX['patta']}/hierarchy", timeout=STATUS_TIMEOUT_S) as r:
            return {"fetcher_url": FETCHER_URL, "reachable": r.status == 200}
    except NETWORK_ERRORS as e:
        return {"fetcher_url": FETCHER_URL, "reachable": False, "error": str(getattr(e, "reason", e))}


def rejection(method: str, kind: str, rest: str) -> tuple[int, str] | None:
    """(status, detail) when the request must not be forwarded, else None."""
    head, _, tail = rest.partition("/")
    if head == "loans" and tail:
        if kind != "ec" or method != "GET" or not SID_RE.match(tail):
            return 400, "Invalid search id."
    elif head == "download" and tail:
        if method != "GET" or not SID_RE.match(tail):
            return 400, "Invalid download id."
    elif head == "file" and tail:
        if kind != "tngis" or method != "GET" or not TNGIS_FILE_RE.fullmatch(tail):
            return 400, "Invalid file name."
    elif head == "results" and tail:
        if kind != "fmb" or method != "GET" or ".." in tail or not FILE_RE.match(tail):
            return 400, "Invalid file name."
    elif (method, rest) not in ALLOWED[kind]:
        return 404, f"Unknown document endpoint: {method} {kind}/{rest}."
    return None


def _proxied_links(obj, kind: str):
    """Point the fetcher's download links back through this server."""
    if not isinstance(obj, dict):
        return obj
    if isinstance(obj.get("download_url"), str):
        dl_kind = "ec" if kind == "upload" else kind          # uploaded ECs are served by the EC route
        obj["download_url"] = f"/api/docs/{dl_kind}/download/{obj['download_url'].rstrip('/').split('/')[-1]}"
    if isinstance(obj.get("pdf_url"), str):
        obj["pdf_url"] = f"/api/docs/{kind}/results/{obj['pdf_url'].rstrip('/').split('/')[-1]}"
    return obj


def _fetch(method: str, url: str, body: bytes | None) -> tuple[bytes, str, int, str | None]:
    req = urllib.request.Request(url, data=body, method=method,
                                 headers={"Content-Type": "application/json"} if body is not None else {})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
            return r.read(), r.headers.get("Content-Type", ""), r.status, r.headers.get("Content-Disposition")
    except urllib.error.HTTPError as e:
        return e.read(), e.headers.get("Content-Type", ""), e.code, None


def handle(handler, method: str, kind: str, rest: str, query: str, body: bytes | None = None) -> bool:
    """Forward one request and write the reply to handler; False if kind is not a document route."""
    if kind not in PREFIX:
        return False
    rest = rest.strip("/")
    rejected = rejection(method, kind, rest)
    if rejected:
        handler.send_json({"detail": rejected[1]}, rejected[0])
        return True

    url = f"{FETCHER_URL}{PREFIX[kind]}/{rest}" + (f"?{query}" if query else "")
    try:
        data, ctype, code, disp = _fetch(method, url, body)
    except NETWORK_ERRORS as e:
        handler.send_json({"detail": f"The document fetcher at {FETCHER_URL} is not reachable "
                                     f"({getattr(e, 'reason', e)}). Start it, or set FETCHER_URL."}, 503)
        return True

    if "json" in ctype:
        try:
            obj = json.loads(data)
        except ValueError:
            obj = None
        else:
            handler.send_json(_proxied_links(obj, kind), code)
            return True
    handler.send_response(code)
    handler.send_header("Content-Type", ctype or "application/octet-stream")
    handler.send_header("Content-Length", str(len(data)))
    if disp:
        handler.send_header("Content-Disposition", disp)
    handler.end_headers()
    handler.wfile.write(data)
    return True
