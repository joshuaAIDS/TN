import re


_FAC_ROW = re.compile(r"(?m)^\s*(\d{1,2})\.?\s+(.+?)\s+(\d+(?:\.\d+)?)\s*Km\b", re.I)


def _facility_rows(text):
    t = (text or "").replace("\t", " ")
    rows = []
    for m in _FAC_ROW.finditer(t):
        rows.append({"name": re.sub(r"\s+", " ", m.group(2)).strip(), "km": float(m.group(3))})
    return rows
