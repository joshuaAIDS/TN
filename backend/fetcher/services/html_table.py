"""Minimal HTML table reader (from the original engine/harvest.py parse_html_table)."""
from html.parser import HTMLParser


class _TableParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.rows: list[list[str]] = []
        self._row: list[str] | None = None
        self._cell: list[str] | None = None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self._row = []
        elif tag in ("td", "th") and self._row is not None:
            self._cell = []

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self._cell is not None and self._row is not None:
            self._row.append(" ".join("".join(self._cell).split()))
            self._cell = None
        elif tag == "tr" and self._row is not None:
            if any(self._row):
                self.rows.append(self._row)
            self._row = None

    def handle_data(self, data):
        if self._cell is not None:
            self._cell.append(data)


def parse_html_table(html_text: str) -> tuple[dict, list[list[str]]]:
    """Returns (label->value pairs from 2-cell rows, all rows as lists of cell text)."""
    parser = _TableParser()
    parser.feed(html_text or "")
    fields: dict[str, str] = {}
    rows: list[list[str]] = []
    for row in parser.rows:
        cleaned = [c.strip() for c in row]
        rows.append(cleaned)
        if len(cleaned) == 2 and cleaned[0] and cleaned[1]:
            label = cleaned[0].rstrip(":").strip()
            if label and label not in fields:
                fields[label] = cleaned[1]
    return fields, rows
