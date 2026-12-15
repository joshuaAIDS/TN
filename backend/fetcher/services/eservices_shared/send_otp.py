"""send_otp: type the mobile number and press Get OTP."""
import re

from core.errors import FetchError

from .otp_patterns import OTP_LIMIT_RE, OTP_OK_RE, TIMER_RE, _OTP_TEXT_JS


def send_otp(page, mobile_no: str, dialogs: list | None = None) -> dict:
    """Type the mobile number on the filled form, press Get OTP and read the portal's answer for ~10 s.

    A refusal raises FetchError (429 for the per-number OTP limit). otp_confirmed is False when the
    portal said nothing, so the SMS may not have been sent."""
    if not re.fullmatch(r"\d{10}", mobile_no or ""):
        raise FetchError("Enter a 10-digit mobile number.", 400)
    box = page.get_by_role("textbox", name=re.compile(r"Mobile", re.I))
    if not box.count():
        box = page.locator("input[placeholder*='Mobile' i], input[name*='mobile' i]")
    box.first.fill(mobile_no)
    seen = len(dialogs) if dialogs is not None else 0
    before = set()
    try:
        before = set(page.evaluate(_OTP_TEXT_JS)["texts"])
    except Exception:
        pass
    page.get_by_role("button", name=re.compile(r"Get\s*OTP", re.I)).first.click()
    print("[eservices] Get OTP clicked", flush=True)
    msg, box_seen, timer, page_msg = "", False, False, ""
    for _ in range(20):
        page.wait_for_timeout(500)
        new = [m for m in (dialogs or [])[seen:] if m and m.strip()]
        if new:
            msg = new[-1]                                  # a pop-up is the portal's definitive answer
            break
        try:
            st = page.evaluate(_OTP_TEXT_JS)
            box_seen = box_seen or st["otpBox"]
            timer = timer or st["timer"]
            fresh = [t for t in st["texts"] if t not in before and not TIMER_RE.fullmatch(t.strip())]
            ok = [t for t in fresh if OTP_OK_RE.search(t) or OTP_LIMIT_RE.search(t)]
            if ok:
                msg = ok[-1]
                break
            if fresh:
                page_msg = fresh[-1]                       # other page text: note it, keep waiting
            if timer and not fresh:
                continue                                   # timer running; the "sent to…" line may follow
        except Exception:
            pass
    if not msg and timer:
        print("[eservices] OTP timer started - OTP sent", flush=True)
        return {"otp_confirmed": True, "otp_message": page_msg if OTP_OK_RE.search(page_msg or "") else "OTP sent (timer started)"}
    if msg and OTP_LIMIT_RE.search(msg):
        print(f"[eservices] OTP limit - portal says: {msg!r}", flush=True)
        raise FetchError(f"eservices.tn.gov.in says: {msg}. This mobile number has reached its OTP limit; "
                         f"try again later or use another number.", 429)
    if msg and not OTP_OK_RE.search(msg) and not TIMER_RE.fullmatch(msg.strip()):
        print(f"[eservices] OTP not sent - portal says: {msg!r}", flush=True)
        raise FetchError(f"eservices.tn.gov.in says: {msg}", 400)
    if msg:
        print(f"[eservices] portal says: {msg!r}", flush=True)
        return {"otp_confirmed": True, "otp_message": msg}
    print(f"[eservices] no answer from eservices after Get OTP (OTP box visible: {box_seen})", flush=True)
    return {"otp_confirmed": box_seen, "otp_message": ""}
