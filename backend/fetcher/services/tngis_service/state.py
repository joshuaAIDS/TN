"""The one TNGIS Playwright session: modules mutate S in place and run browser work on EXEC."""
import threading
from concurrent.futures import ThreadPoolExecutor

EXEC = ThreadPoolExecutor(max_workers=1, thread_name_prefix="tngis")   # Playwright objects stay in this thread
S: dict = {
    "pw": None, "browser": None, "context": None, "page": None,
    "logged_in": False, "login_at": 0.0,
    "captured": {},        # url -> (content type, body, time): files the viewer downloaded while capturing
    "capturing": False,    # files are kept only while a Patta View / FMB / G-Value step is waiting for one
    "map_hint": None,      # "map" or "locate": how the last lookup reached the plot (kept across browser restarts)
    "form_at": 0.0,        # when the login form was last filled (warm-up or start_login)
    "login_resp": None,    # (status, time) of the last login request the viewer sent
    "last_used": 0.0,      # last lookup / login / keep-alive, for the keep-alive timer
}
LOCK = threading.Lock()
