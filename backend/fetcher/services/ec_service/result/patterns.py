"""Regexes and in-page JS snippets used to read TNREGINET's answers."""
import re

_AVAIL_RE = re.compile(
    r"Data\s+Availability\s+Period\s+for\s+Village\s+(.+?)\s+(\S.*?)\s+Sub\s*Registrar\s+Office\s*:?\s*"
    r"From\s+(\d{1,2}-[A-Za-z]{3}-\d{4})\s+To\s+(\d{1,2}-[A-Za-z]{3}-\d{4})", re.I | re.S)

_MARK_RESULT_LINK_JS = """() => {
  document.querySelectorAll('[data-ecdl]').forEach(a => a.removeAttribute('data-ecdl'));
  const links = [...document.querySelectorAll('a')].filter(a =>
      /click\\s*here/i.test(a.innerText || '') && a.offsetParent !== null);
  for (const a of links) {
    const around = ((a.parentElement && a.parentElement.innerText) || '').toLowerCase();
    if (around.includes('availab')) continue;   // "Click Here to know data availability period"
    a.setAttribute('data-ecdl', '1');
    return true;
  }
  return false;
}"""

_POPUP_TEXT_JS = """() => {
  const sel = '.modal.show, .modal.in, [role=dialog], [role=alertdialog], .swal2-popup, .bootbox, .ui-dialog, .alert-danger';
  const out = [];
  document.querySelectorAll(sel).forEach(el => {
    if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return;
    const t = (el.innerText || '').trim();
    if (t && !/mobile app/i.test(t)) out.push(t.replace(/\\s+/g, ' ').slice(0, 300));
  });
  return out;
}"""

# Plain-text answers TNREGINET prints under the Search button.
_NIL_RE = re.compile(r"no\s+documents?\s+registered|no\s+records?\s+found|no\s+data\s+found|nil\s+encumbrance", re.I)
_BAD_CAPTCHA_RE = re.compile(r"[^.\n]*(?:invalid|incorrect|wrong)[^.\n]*(?:captcha|code)[^.\n]*\.?"
                             r"|[^.\n]*(?:captcha|code)[^.\n]*(?:invalid|incorrect|wrong|mismatch)[^.\n]*\.?", re.I)
# TNREGINET will not show an EC with more than 200 schedules on screen; it offers to email it instead.
_TOO_MANY_RE = re.compile(r"more\s+than\s+\d+[^.]*|schedules?[^.]*more\s+than|ec\s+pdf\s+will\s+be\s+sent", re.I)
_PORTAL_MSG_RE = re.compile(r"invalid|incorrect|wrong\s+captcha|not\s+available|please\s+(select|enter)|error", re.I)
