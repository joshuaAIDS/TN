from datetime import date

from core.errors import FetchError

_MONTH_ABBR = {
    1: "Jan", 2: "Feb", 3: "Mar", 4: "Apr", 5: "May", 6: "Jun",
    7: "Jul", 8: "Aug", 9: "Sep", 10: "Oct", 11: "Nov", 12: "Dec",
}


def _pick_date(page, field_selector: str, target_date: date) -> None:
    date_str = f"{target_date.day:02d}-{_MONTH_ABBR[target_date.month]}-{target_date.year}"
    box = page.locator(field_selector)
    box.click()
    box.fill(date_str)
    page.keyboard.press("Escape")

    if date_str not in box.input_value():
        # The calendar widget sometimes treats Escape as cancel; retry once committing with Tab.
        box.click()
        box.fill(date_str)
        page.keyboard.press("Tab")

    actual_value = box.input_value()
    if date_str not in actual_value:
        raise FetchError(
            f"tnreginet.gov.in did not accept '{date_str}' in field '{field_selector}' "
            f"(it shows '{actual_value}'). Try the search again.",
            502,
        )
