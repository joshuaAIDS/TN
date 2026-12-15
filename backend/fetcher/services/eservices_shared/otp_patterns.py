"""Regexes and page-reading script used by send_otp."""
import re


OTP_OK_RE = re.compile(r"otp.*(sent|success|generated)|sent.*otp|success", re.I)


TIMER_RE = re.compile(r"\d{1,2}:\d{2}")
OTP_LIMIT_RE = re.compile(r"maximum|exceed|limit|try\s+(again\s+)?after|too\s+many|blocked", re.I)
_OTP_TEXT_JS = r"""() => {
  const out = [];
  for (const sel of ['#smsmsg', '#otpmsg', '.otpmsg', '#msg', '.alert']) {
    document.querySelectorAll(sel).forEach(el => { const t = (el.innerText || '').trim(); if (t && el.offsetParent !== null) out.push(t); });
  }
  const cd = document.querySelector('#countdown');           // "2:00" timer = eservices started the OTP clock
  const timer = !!(cd && cd.offsetParent !== null && /\d+:\d\d/.test(cd.innerText || ''));
  const box = document.querySelector('#otpno, input[name=otpno], input[placeholder*="OTP(6" i]');
  return { texts: out, otpBox: !!(box && box.offsetParent !== null), timer };
}"""
