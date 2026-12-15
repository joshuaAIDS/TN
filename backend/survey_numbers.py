"""Survey number normalisation shared by the parcel index and the road-widening notices."""
import re

_LAST_PART = re.compile(r"[^0-9A-Z]*(?:\d+|[A-Z]+)$")


def norm_survey(s: object) -> str:
    """' 148 / 1a ' -> '148/1A'."""
    return re.sub(r"\s+", "", str(s or "")).upper()


# The fetcher deploys separately and keeps its own copy of this rule (ec_service parent_subdivisions);
# tests/fetcher/test_ec_parent_surveys.py checks that the two agree.
def survey_lineage(survey: str) -> list[str]:
    """'148/1A2' -> ['148/1A2', '148/1A', '148/1', '148']: the number asked for, then each parent."""
    s = norm_survey(survey)
    out = [s]
    while "/" in s:
        parent = _LAST_PART.sub("", s).rstrip("/-")
        if not parent or parent == s:
            break
        out.append(parent)
        s = parent
    return out
