"""State-specific settings and paths for PlotChoice (Tamil Nadu and Andhra Pradesh).

Default remains Tamil Nadu (`backend/data`) when neither `--state` nor `PLOTCHOICE_STATE` is set,
so existing installs and tests keep working unchanged.
"""
import argparse
import os

STATES = {
    "TN": {
        "code": "TN",
        "name": "Tamil Nadu",
        "lgd_state": "TAMIL NADU",
        "subdistrict_label": "Taluk",
        "data_dir": "data",
        "bbox": (76.0, 7.9, 80.6, 13.7),
        "center": [78.4, 10.85],
        "source": "TNGIS cadastral snapshot (via DataMeet / ramSeraph indian_cadastrals) — demo only",
        "survey_attribution": (
            "Survey boundaries: TNGIS (Survey and Settlement Department), 2023–24 snapshot. "
            "Indicative only, not for legal or survey use."
        ),
        "cadastral_url": "https://github.com/ramSeraph/indian_cadastrals/releases/download/tamil-nadu/TNGIS_TN_Cadastrals.parquet",
        "cadastral_file": "TNGIS_TN_Cadastrals.parquet",
        "cgwb_regex": r"Tamil\s*Nadu",
        "cgwb_match": "tamil",
        "soil_file": "soil_tn.npz",
        "ecourts_state_code": "10",
    },
    "AP": {
        "code": "AP",
        "name": "Andhra Pradesh",
        "lgd_state": "ANDHRA PRADESH",
        "subdistrict_label": "Mandal",
        "data_dir": "data_ap",
        "bbox": (76.7, 12.6, 84.8, 19.2),
        "center": [80.6, 15.9],
        "source": "APSAC cadastral snapshot (via DataMeet / ramSeraph indian_cadastrals) — demo only",
        "survey_attribution": (
            "Survey boundaries: APSAC (Andhra Pradesh Space Applications Centre), open cadastral snapshot. "
            "Indicative only, not for legal or survey use."
        ),
        "cadastral_url": "https://github.com/ramSeraph/indian_cadastrals/releases/download/andhra-pradesh/APSAC_AP_Cadastrals.parquet",
        "cadastral_file": "APSAC_AP_Cadastrals.parquet",
        "cgwb_regex": r"Andhra\s*Pradesh",
        "cgwb_match": "andhra",
        "soil_file": "soil_ap.npz",
        "ecourts_state_code": "2",
    },
    "ALL": {
        "code": "ALL",
        "name": "Tamil Nadu & Andhra Pradesh",
        "lgd_state": "TAMIL NADU & ANDHRA PRADESH",
        "subdistrict_label": "Taluk / Mandal",
        "states": ("TN", "AP"),
        "data_dir": "data",
        "bbox": (76.0, 7.9, 84.8, 19.2),
        "center": [79.8, 13.5],
        "source": "TNGIS (TN) & APSAC (AP) cadastral snapshots (via DataMeet / ramSeraph indian_cadastrals) — demo only",
        "survey_attribution": (
            "Survey boundaries: TNGIS (TN Survey & Settlement) and APSAC (AP). "
            "Indicative only, not for legal or survey use."
        ),
        "soil_file": "soil_tn.npz",
    },
}

_ALIASES = {
    "tn": "TN",
    "tamilnadu": "TN",
    "tamil nadu": "TN",
    "ap": "AP",
    "andhrapradesh": "AP",
    "andhra pradesh": "AP",
    "all": "ALL",
    "both": "ALL",
    "tnap": "ALL",
    "tn+ap": "ALL",
    "tn-ap": "ALL",
    "tn&ap": "ALL",
}


def resolve_state(state: str | None = None) -> str:
    raw = (state if state is not None else os.environ.get("PLOTCHOICE_STATE", "TN")).strip()
    key = _ALIASES.get(raw.lower(), raw.upper())
    if key not in STATES:
        raise SystemExit(f"Unknown state {raw!r}. Supported states: {', '.join(STATES)}")
    return key


def state_config(state: str | None = None) -> dict:
    return STATES[resolve_state(state)]


def resolve_data_dir(backend_root: str, state: str | None = None, data_dir: str | None = None) -> str:
    chosen = (data_dir if data_dir is not None else os.environ.get("PLOTCHOICE_DATA", "")).strip()
    if chosen:
        return chosen if os.path.isabs(chosen) else os.path.join(backend_root, chosen)
    return os.path.join(backend_root, state_config(state)["data_dir"])


def state_sources(backend_root: str, state: str | None = None, data_dir: str | None = None) -> list[tuple[str, str]]:
    """[(state_code, data_dir), ...] for single-state or combined multi-state mode."""
    cfg = state_config(state)
    codes = cfg.get("states")
    if not codes:
        return [(cfg["code"], resolve_data_dir(backend_root, cfg["code"], data_dir))]
    return [(c, os.path.join(backend_root, STATES[c]["data_dir"])) for c in codes]


def add_state_args(ap: argparse.ArgumentParser) -> None:
    ap.add_argument("--state", default=None, help="State code: TN (default), AP, or ALL (both TN and AP)")
    ap.add_argument("--data-dir", dest="data_dir", default=None, help="Override data folder (default: data for TN, data_ap for AP)")
