"""Reads the eCourts party-name result list and a case history page. Pure functions over HTML text.

The list (the `party_data` of casestatus/submitPartyName) is one table: a row naming the court
establishment, then that court's cases as "Sr No | Case Type/Case Number/Case Year | Petitioner
versus Respondent | View". The CNR is only in the View link's onclick arguments.
"""
import re
from html.parser import HTMLParser

from core.errors import FetchError

CNR_RE = re.compile(r"\b[A-Z]{4}\d{12}\b")
_VERSUS_RE = re.compile(r"\n\s*(?:vs\.?|versus|v/s)\s*\n|\s+(?:vs\.?|versus|v/s)\s+", re.I)
# Only the portal's own "no record" wording: its block page ("Search Page not Found") must not read as "no case".
_NONE_RE = re.compile(r"records?\s*not\s*found|no\s+records?\s+found|no\s+cases?\s+found", re.I)
HISTORY_LABELS = {
    "next hearing date": "next_hearing",
    "case stage": "stage",
    "case status": "case_status",
    "decision date": "decision_date",
    "nature of disposal": "disposal",
    "court number and judge": "judge",
    "first hearing date": "first_hearing",
    "registration date": "registration_date",
}


class _Rows(HTMLParser):
    """Table rows as [cells, onclicks]; <br> becomes a line break inside a cell."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows, self._row, self._cell, self._clicks = [], None, None, []

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self._row, self._clicks = [], []
        elif tag in ("td", "th") and self._row is not None:
            self._cell = []
        elif tag == "br" and self._cell is not None:
            self._cell.append("\n")
        onclick = dict(attrs).get("onclick")
        if onclick and self._row is not None:
            self._clicks.append(onclick)

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self._cell is not None and self._row is not None:
            text = "\n".join(" ".join(line.split()) for line in "".join(self._cell).split("\n"))
            self._row.append(text.strip())
            self._cell = None
        elif tag == "tr" and self._row is not None:
            if any(self._row):
                self.rows.append((self._row, self._clicks))
            self._row = None

    def handle_data(self, data):
        if self._cell is not None:
            self._cell.append(data)


def _rows(html: str) -> list:
    parser = _Rows()
    parser.feed(html or "")
    return parser.rows


def split_parties(text: str) -> tuple:
    """'RAMASAMY\\nVs\\nMUTHU' -> ('RAMASAMY', 'MUTHU')."""
    parts = _VERSUS_RE.split(text or "", maxsplit=1)
    clean = lambda s: " ".join(s.split())
    return (clean(parts[0]), clean(parts[1])) if len(parts) == 2 else (clean(parts[0]), "")


def _case_number(text: str) -> dict:
    """'O.S./123/2015' -> type O.S., number 123, year 2015."""
    parts = [p.strip() for p in (text or "").split("/")]
    if len(parts) >= 3 and parts[-1].isdigit() and parts[-2].isdigit():
        return {"case_type": "/".join(parts[:-2]), "case_no": parts[-2], "case_year": parts[-1]}
    return {"case_type": "", "case_no": text or "", "case_year": ""}


def parse_party_list(html: str) -> list:
    """Cases in the result list. Raises FetchError when the answer is neither a list nor a
    'no record' message, so an unreadable page is never reported as 'no case'."""
    cases, court = [], ""
    for cells, clicks in _rows(html):
        filled = [c for c in cells if c]
        if len(filled) == 1 and not filled[0].isdigit():
            court = filled[0]
            continue
        if len(cells) < 3 or not cells[0].rstrip(".").isdigit():
            continue
        petitioner, respondent = split_parties(cells[2])
        cnr = next((m.group(0) for c in clicks if (m := CNR_RE.search(c))), "")
        cases.append({"case": " ".join(cells[1].split()), **_case_number(cells[1]), "court": court,
                      "petitioner": petitioner, "respondent": respondent, "cnr": cnr})
    if not cases and not _NONE_RE.search(re.sub(r"<[^>]+>", " ", html or "")):
        raise FetchError("The eCourts answer could not be read. Open the search on the portal to check.", 502)
    return cases


def parse_history(html: str) -> dict:
    """Status fields of a case history page: label cell, then value cell (': 15th December 2026')."""
    out = {}
    for cells, _ in _rows(html):
        for i, cell in enumerate(cells[:-1]):
            key = HISTORY_LABELS.get(cell.rstrip(": ").strip().lower())
            if key and key not in out:
                value = " ".join(cells[i + 1].lstrip(": ").split())
                if value:
                    out[key] = value
    return out
