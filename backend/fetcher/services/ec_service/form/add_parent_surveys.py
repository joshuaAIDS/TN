from ..portal_selectors import ADD_BUTTON, SUBDIVISION_NO_INPUT, SURVEY_NO_INPUT
from ..result.read_availability_popup import _read_availability_popup
from .parent_subdivisions import _parent_subdivisions


def _add_parent_surveys(page, survey_no: str, sub_division: str) -> list[str]:
    """Add each parent survey as another row of the same search; returns the rows added.

    Deeds registered before a sub-division recite the parent number (148/1, not 148/1A), and the form
    searches all added rows behind one captcha."""
    added = []
    for sub in _parent_subdivisions(sub_division):
        label = f"{survey_no}/{sub}" if sub else survey_no
        try:
            page.locator(SURVEY_NO_INPUT).fill(survey_no, timeout=3000)
            page.locator(SUBDIVISION_NO_INPUT).fill(sub, timeout=3000)
            page.locator(ADD_BUTTON).click(timeout=3000)
        except Exception as e:
            print(f"[ec] could not add parent survey {label}: {e}", flush=True)
            break
        page.wait_for_timeout(800)
        _read_availability_popup(page)
        added.append(label)
    return added
