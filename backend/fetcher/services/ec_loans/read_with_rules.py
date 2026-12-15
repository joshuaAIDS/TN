"""read_with_rules: read the EC text with plain rules (no AI)."""
import re

from services.tamil import fix_order

from .patterns import AMOUNT_RE, CONSID_RE, DATE_RE, DOC_RE, NOT_A_ROW_RE, PREV_RE, SHORT_DOC_RE
from .words import ALL_WORDS


def _short_year(y: str) -> str:
    n = int(y)
    return str(1900 + n if n > 30 else 2000 + n)


def _refs_from_prev_label(block: str) -> list[str]:
    """Documents named after 'Previous document no' / 'முந்தைய ஆவண எண்' (also '1399/ 87')."""
    out = []
    for m in PREV_RE.finditer(block):
        val = m.group(1)
        for r in DOC_RE.finditer(val):
            out.append(f"{int(r.group(1))}/{r.group(2)}")
        for r in SHORT_DOC_RE.finditer(val):
            out.append(f"{int(r.group(1))}/{_short_year(r.group(2))}")
    return out


def read_with_rules(text: str) -> list[dict]:
    """One entry per registered document in an English or Tamil EC.

    A row starts with its document number (1234/2015) followed closely by a date; numbers written after a
    'previous document' label are references, not rows."""
    flat = re.sub(r"\s+", " ", fix_order(text))
    nums = list(DOC_RE.finditer(flat))
    starts, first_seen = [], set()
    for k, m in enumerate(nums):
        doc = f"{int(m.group(1))}/{m.group(2)}"
        stop = nums[k + 1].start() if k + 1 < len(nums) else len(flat)
        before = flat[max(0, m.start() - 60): m.start()]
        if NOT_A_ROW_RE.search(before):
            continue                                   # "முந்தைய ஆவண எண்: 1399/1987" is a reference
        # A row starts where a date follows before the next document number, and only once per number.
        if doc not in first_seen and DATE_RE.search(flat[m.end(): min(stop, m.end() + 150)]):
            starts.append(m)
            first_seen.add(doc)
    entries, seen = [], set()
    for i, m in enumerate(starts):
        end = starts[i + 1].start() if i + 1 < len(starts) else min(len(flat), m.end() + 2500)
        block = flat[m.start(): end][:3000]
        low = block.lower()
        # The document type is the first type word after the number; the longer phrase wins a tie.
        hits = [(at, -len(w), w) for w in ALL_WORDS if (at := low.find(w)) >= 0]
        if not hits:
            continue
        nature = min(hits)[2]
        doc = f"{int(m.group(1))}/{m.group(2)}"
        if doc in seen:
            continue
        seen.add(doc)
        refs = _refs_from_prev_label(block) + [f"{int(r.group(1))}/{r.group(2)}" for r in DOC_RE.finditer(block[len(m.group(0)):])]
        d = DATE_RE.search(block)
        c = CONSID_RE.search(block)
        a = AMOUNT_RE.search(block)
        amount = (c.group(1) or "") if c else (a.group(1) if a else "")
        entries.append({
            "doc_no": doc, "date": d.group(0) if d else "", "nature": nature,
            "executant": "", "claimant": "", "amount": amount.strip(","),
            "refers_to": [x for x in dict.fromkeys(refs) if x != doc],
        })
    return entries
