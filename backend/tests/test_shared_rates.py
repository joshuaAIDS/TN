"""Rates the backend and the frontend both carry must agree."""
import importlib
import json
import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
FRONT = ROOT / "frontend" / "src" / "tools" / "data"
FETCHER = ROOT / "backend" / "fetcher"


@pytest.fixture
def guideline(monkeypatch):
    monkeypatch.delenv("STAMP_DUTY_PCT", raising=False)
    monkeypatch.delenv("REG_FEE_PCT", raising=False)
    if str(FETCHER) not in sys.path:
        sys.path.insert(0, str(FETCHER))
    import services.guideline_service as g
    return importlib.reload(g)


def test_frontend_fallback_matches_fetcher_defaults(guideline):
    front = json.loads((FRONT / "saleDeed.json").read_text(encoding="utf-8"))
    assert front["stampDutyPct"] == guideline.DEFAULT_STAMP_DUTY_PCT
    assert front["registrationFeePct"] == guideline.DEFAULT_REG_FEE_PCT
    assert front["checked"] == guideline.RATES_CHECKED
    assert front["source"] == guideline.RATES_SOURCE


def test_rates_answer_defaults(guideline):
    assert guideline.rates() == {"stamp_duty_pct": 7.0, "reg_fee_pct": 2.0, "checked": "November 2026",
                                 "source": guideline.RATES_SOURCE}


def test_rates_answer_follows_env(guideline, monkeypatch):
    monkeypatch.setenv("REG_FEE_PCT", "4")
    g = importlib.reload(guideline)
    r = g.rates()
    assert (r["stamp_duty_pct"], r["reg_fee_pct"]) == (7.0, 4.0)
    assert "settings" in r["checked"]
    monkeypatch.delenv("REG_FEE_PCT")
    importlib.reload(g)


def test_bridge_forwards_rates():
    import fetcher_bridge as b
    assert b.rejection("GET", "guideline", "rates") is None
    assert b.rejection("POST", "guideline", "rates") is not None


def test_tax_rules_file_is_complete():
    t = json.loads((FRONT / "taxRules.json").read_text(encoding="utf-8"))
    years = sorted(int(y) for y in t["cii"])
    assert years == list(range(2001, t["latestCiiFy"] + 1)), "every financial year from 2001 needs an index"
    vals = [t["cii"][str(y)] for y in years]
    assert vals[0] == 100 and all(b > a for a, b in zip(vals, vals[1:]))
    for k in ("ltcgRatePct", "ltcgIndexedRatePct", "cessPct", "grandfatherDate", "baseDate", "longTermMonths",
              "guidelineTolerance", "checked"):
        assert k in t
