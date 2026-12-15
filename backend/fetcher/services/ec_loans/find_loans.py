"""find_loans: the open/closed loan decision (same for both readers)."""
from datetime import datetime

from .classify import classify
from .patterns import DOC_RE

_UNDATED = datetime.min
_DATE_FORMATS = ("%d-%b-%Y", "%d-%m-%Y", "%d/%m/%Y", "%d.%m.%Y")


def _norm_doc(s: str) -> str:
    m = DOC_RE.search(s or "")
    return f"{int(m.group(1))}/{m.group(2)}" if m else (s or "").strip()


def _when(e: dict) -> datetime | None:
    """Registration date, else 1 January of the document's year, else None."""
    text = (e.get("date") or "").strip().title()
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(text, fmt)
        except ValueError:
            pass
    m = DOC_RE.search(e.get("doc_no", ""))
    return datetime(int(m.group(2)), 1, 1) if m else None


def _verdict(entries: list, loans: list, open_n: int) -> str:
    if not entries:
        return "No documents could be read from this EC."
    if open_n:
        return f"{open_n} loan(s) with no release in this EC."
    if loans:
        return "All loans in this EC have a matching receipt/release."
    return "No loan (mortgage) documents in this EC."


def find_loans(entries: list[dict]) -> dict:
    """Pair each loan with the receipts or releases that close it and count the loans left open."""
    for e in entries:
        e["doc_no"] = _norm_doc(e["doc_no"])
        e["kind"] = classify(e.get("nature", ""))
        refs = (_norm_doc(r) for r in e.get("refers_to", []))
        e["refers_to"] = [r for r in refs if r != e["doc_no"]]
    loans = [e for e in entries if e["kind"] == "loan"]
    closers = [e for e in entries if e["kind"] == "loan closed"]
    when = {id(e): _when(e) for e in loans + closers}
    closed_by = {l["doc_no"]: [] for l in loans}
    matched, unmatched = set(), []
    for c in closers:                                    # 1) the receipt names the loan's document number
        named = [r for r in c["refers_to"] if r in closed_by]
        for r in named:
            closed_by[r].append(c["doc_no"])
        if named:
            matched.add(c["doc_no"])
        else:
            unmatched.append(c)
    for c in sorted(unmatched, key=lambda x: when[id(x)] or _UNDATED):
        # 2) Some receipts name the owner's title deed instead of the loan (seen in real TNREGINET ECs):
        #    close the most recent loan registered before the receipt that is still open.
        cw = when[id(c)]
        open_before = [l for l in loans if not closed_by[l["doc_no"]]
                       and (cw is None or (when[id(l)] and when[id(l)] <= cw))]
        if open_before:
            target = max(open_before, key=lambda l: when[id(l)] or _UNDATED)
            closed_by[target["doc_no"]].append(f'{c["doc_no"]} (matched by date)')
            c["matched_by_date"] = target["doc_no"]
            matched.add(c["doc_no"])
    out_loans = []
    for l in loans:
        l["status"] = "closed" if closed_by[l["doc_no"]] else "open"
        out_loans.append({**l, "closed_by": closed_by[l["doc_no"]]})
    open_n = sum(1 for l in out_loans if l["status"] == "open")
    return {"verdict": _verdict(entries, out_loans, open_n), "open_loans": open_n, "loans": out_loans,
            "unmatched_closers": [c["doc_no"] for c in closers if c["doc_no"] not in matched], "entries": entries}
