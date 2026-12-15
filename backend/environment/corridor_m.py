def _corridor_m(kind, kv):
    """Half-width of the usual right-of-way of an overhead line, by voltage (approximate, metres)."""
    if kind == "minor line":
        return 7.5                      # 11–33 kV distribution
    if kv >= 400:
        return 26.0
    if kv >= 220:
        return 17.5
    if kv >= 110:
        return 13.5
    if kv >= 66:
        return 9.0
    if kv > 0:
        return 7.5
    return 13.5                         # transmission line with no voltage tag: assume 110 kV
