import re


def _parse_info(text):
    """Read the 'Land Parcel Information' box. Labels and values can come on one line or the next,
    depending on how the page lays out its grid, so each value is found by its own shape."""
    t = re.sub(r"[ \t]+", " ", text or "")
    info = {}
    for k in ("district", "taluk", "village"):
        m = re.search(rf"{k}\s*:\s*\n?\s*([^\n]+)", t, re.I)
        if m:
            v = m.group(1).strip()
            info[k] = v.split(" / ")[0].strip()
            if " / " in v:
                info[k + "_ta"] = v.split(" / ", 1)[1].strip()
    m = re.search(r"LGD\s*Code\s*:\s*(\d+)\s*(?:\((\w+)\))?", t, re.I)
    if m:
        info["lgd"] = m.group(1)
        if m.group(2):
            info["area_type"] = m.group(2)
    m = re.search(r"\b(\d{3}[A-Z0-9]{11})\b", t)                 # ULPIN: 14 characters, starts with digits
    if not m:                                                    # else: the first ID-like word after the "ULPIN" label
        m = re.search(r"ULPIN\s*:?(?:\s*Centroid\s*:?)?(?:\s*Survey)?(?:\s*Sub)?\s*([0-9A-Z]{8,20})\b", t, re.I)
    if m and m.group(1).upper() not in ("CENTROID", "SURVEY", "NUMBER"):
        info["ulpin"] = m.group(1).upper()
    elif re.search(r"ULPIN", t, re.I):
        print(f"[tngis] ULPIN label seen but no value read; text near it: {t[t.upper().find('ULPIN'):][:120]!r}", flush=True)
    m = re.search(r"Survey\b.*?Number\s*:\s*([0-9A-Z/]+)", t, re.I | re.S)
    if m:
        info["survey"] = m.group(1)
    m = re.search(r"Sub\b.*?Division\s*:\s*([0-9A-Z\-]+)", t, re.I | re.S)
    if m:
        info["subdiv"] = m.group(1)
    m = re.search(r"\b(\d{1,2}\.\d{4,})\s*,\s*(\d{2}\.\d{4,})", t)
    if m:
        info["centroid"] = [float(m.group(1)), float(m.group(2))]
    return info
