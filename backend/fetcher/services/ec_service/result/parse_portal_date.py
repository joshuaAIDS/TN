from datetime import date, datetime


def _parse_portal_date(text: str) -> date:
    return datetime.strptime(text.strip().title(), "%d-%b-%Y").date()
