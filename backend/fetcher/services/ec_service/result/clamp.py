from datetime import date


def _clamp(start_date: date, end_date: date, avail):
    a, b = avail
    return max(start_date, a), min(end_date, b)
